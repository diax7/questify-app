"""Writes what the containers read: the door's settings, the database's, the environment of each, and compose.env."""
import contextlib
import hashlib
import os
import re

from kit import base, catalogue, docker, machine
from kit.base import BACKUPS, KEYS, KIT, LOGS, PROJECT, STATE, Stop

# The users the containers run as; a file with a secret belongs to the one that reads it, and to nobody else.
CADDY, POSTGRES, REDIS = 1000, 70, 999


def fill(text, values, name):
    """Puts the values into the places between @ signs; an unknown place is a mistake in the kit, so it stops."""
    def place(match):
        if match[1] not in values:
            raise Stop(f"{name} asks for {match[1]}, which this version of the kit does not know.")
        return str(values[match[1]])
    return re.sub(r"@([A-Z][A-Z_]+)@", place, text)


def _part(text, name, wanted):
    """Keeps or drops the part of a file between `#@NAME` and `#NAME@`."""
    text = re.sub(rf"^#@{name}\n(.*?)^#{name}@\n", r"\1" if wanted else "", text, flags=re.M | re.S)
    return text


def write_all(settings, state, kit=KIT):
    """Everything but the pair that is live (`point_at`). Returns nothing; a file that did not change is not touched."""
    for path, mode, owner in ((STATE, 0o700, 0), (f"{STATE}/env", 0o700, 0), (f"{STATE}/public", 0o755, 0),
                              (f"{STATE}/edge", 0o755, 0), (f"{STATE}/edge/pages", 0o755, 0), (f"{STATE}/monitoring", 0o755, 0),
                              (f"{STATE}/redis", 0o700, REDIS), (f"{STATE}/database", 0o700, POSTGRES),
                              (f"{STATE}/database/tls", 0o700, POSTGRES), (BACKUPS, 0o700, POSTGRES),
                              (LOGS, 0o755, 0), (f"{LOGS}/edge", 0o700, CADDY)):
        base.folder(path, mode, owner)
    plan = machine.plan(int(settings.get("DATABASE_POOL_SIZE")))
    _edge(settings, kit)
    _database(settings, plan, kit)
    base.write(f"{STATE}/public/probe", base.read(f"{kit}/apps/probe"), 0o755)
    redis = fill(base.read(f"{kit}/redis/redis.conf"),
                 {"REDIS_PASSWORD": settings.get("REDIS_PASSWORD"), "REDIS_MAXMEMORY": f"{plan['redis_data']}mb"}, "redis.conf")
    base.write(f"{STATE}/redis/redis.conf", redis, 0o400, REDIS)
    for name in ("prometheus.yml", "server.rules.yml"):
        base.write(f"{STATE}/monitoring/{name}", base.read(f"{kit}/monitoring/{name}"), 0o644)
    _environments(settings)
    write_compose_env(settings, state, plan)


def _edge(settings, kit):
    own = bool(settings.get("site.crt"))
    if own:
        base.write(f"{STATE}/edge/site.crt", base.read(f"{KEYS}/site.crt"), 0o644)
        base.write(f"{STATE}/edge/site.key", base.read(f"{KEYS}/site.key"), 0o400, CADDY)
    else:
        for name in ("site.crt", "site.key"):
            with contextlib.suppress(FileNotFoundError):
                os.unlink(f"{STATE}/edge/{name}")
    text = _part(base.read(f"{kit}/edge/Caddyfile"), "MONITORING", "monitoring" in settings.on)
    email = settings.get("CERTIFICATE_EMAIL")
    base.write(f"{STATE}/edge/Caddyfile", fill(text, {
        "CERTIFICATE_EMAIL": f"email {email}" if email else "# No mailbox for the certificate company (CERTIFICATE_EMAIL).",
        "CERTIFICATE_FILES": "tls /etc/caddy/site.crt /etc/caddy/site.key" if own else "# An automatic certificate.",
        "HTTP_PORT": settings.get("HTTP_PORT"), "HTTPS_PORT": settings.get("HTTPS_PORT"), "REPORT_PORT": catalogue.REPORT_PORT,
        **{name: settings.get(name) for name in ("WEB_HOST", "CONSOLE_HOST", "API_HOST", "MONITORING_HOST")},
    }, "Caddyfile"), 0o644)
    base.write(f"{STATE}/edge/pages/busy.html", base.read(f"{kit}/edge/pages/busy.html"), 0o644)


def live_file(pair, kit=KIT):
    """What `live.caddy` says when this pair is live, or when the door is closed (None)."""
    if pair is None:
        return base.read(f"{kit}/edge/closed.caddy")
    return fill(base.read(f"{kit}/edge/live.caddy"), {"PAIR": pair}, "live.caddy")


def _second_place(settings):
    if "second-place" not in settings.on:
        return "# No second place (BACKUP_SECOND_PLACE=off)."
    endpoint, _, port = settings.get("BACKUP_S3_ENDPOINT").partition(":")
    lines = {
        "type": "s3", "path": "/questify", "s3-endpoint": endpoint, "s3-region": settings.get("BACKUP_S3_REGION"),
        "s3-bucket": settings.get("BACKUP_S3_BUCKET"), "s3-key": settings.get("BACKUP_S3_KEY_ID"),
        "s3-key-secret": settings.get("BACKUP_S3_KEY_SECRET"), "s3-uri-style": settings.get("BACKUP_S3_STYLE"),
        "storage-port": port, "storage-ca-file": "/etc/questify/backup-ca.crt" if settings.get("backup-ca.crt") else "",
        "cipher-type": "aes-256-cbc", "cipher-pass": settings.get("BACKUP_SECOND_PASSPHRASE"), "bundle": "y", "block": "y",
        "retention-full-type": "time", "retention-full": "30",
    }
    return "\n".join(f"repo2-{name}={value}" for name, value in lines.items() if value)


def _database(settings, plan, kit):
    there = f"{STATE}/database"
    megabytes = {name.upper(): f"{plan[name]}MB" for name in ("shared_buffers", "effective_cache_size", "maintenance_work_mem",
                                                              "work_mem", "max_wal_size", "min_wal_size")}
    text = fill(base.read(f"{kit}/database/postgresql.conf"), {**megabytes, "MAX_CONNECTIONS": plan["max_connections"]},
                "postgresql.conf")
    base.write(f"{there}/postgresql.conf", text, 0o444, POSTGRES)
    for name in ("pg_hba.conf", "pg_ident.conf"):
        base.write(f"{there}/{name}", base.read(f"{kit}/database/{name}"), 0o444, POSTGRES)
    if settings.get("backup-ca.crt"):
        base.write(f"{there}/backup-ca.crt", base.read(f"{KEYS}/backup-ca.crt"), 0o444, POSTGRES)
    # The second file is for while the second place is away (ops/server/database/pgbackrest-push).
    for name, second in (("pgbackrest.conf", _second_place(settings)), ("pgbackrest-local.conf", "# The local place alone.")):
        base.write(f"{there}/{name}", fill(base.read(f"{kit}/database/pgbackrest.conf"), {
            "LOCAL_PASSPHRASE": settings.get("BACKUP_LOCAL_PASSPHRASE"), "LOCAL_DAYS": settings.get("BACKUP_LOCAL_DAYS"),
            "SECOND_PLACE": second, "QUEUE_MAX": f"{plan['waiting_changes']}MiB",
        }, name), 0o400, POSTGRES)


def make_certificate(image):
    """The database's own certificate, made once: the API talks to it encrypted and knows it is the right one."""
    folder = f"{STATE}/database/tls"
    if not os.path.exists(f"{folder}/database.key"):
        made = docker.once(image, "sh", "-c", "openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 3650 "
                           "-subj /CN=database -addext subjectAltName=DNS:database,DNS:restored -keyout /tmp/key -out /tmp/crt "
                           "2>/dev/null && cat /tmp/key /tmp/crt", what="Making the database's certificate")
        key, end, certificate = made.partition("-----END PRIVATE KEY-----\n")
        if not end or "BEGIN CERTIFICATE" not in certificate:
            raise Stop("The database's certificate could not be made: see the log.")
        base.write(f"{folder}/database.crt", certificate, 0o444, POSTGRES)
        base.write(f"{folder}/database.key", key + end, 0o400, POSTGRES)
    base.write(f"{STATE}/public/database.crt", base.read(f"{folder}/database.crt"), 0o444)


def _environments(settings):
    api = catalogue.environment(settings, "api")
    owner = settings.get("DATABASE_OWNER_PASSWORD")
    jobs = {**api, "DATABASE_ADMIN_URL": catalogue.database_url("questify_owner", owner, "questify"),
            "MEDIA_DATABASE_ADMIN_URL": catalogue.database_url("questify_owner", owner, "questify_media")}
    files = {"api": api, "tool": jobs, "monitoring": catalogue.environment(settings, "monitoring")}
    for pair in docker.PAIR_PROFILES:
        files[f"web-{pair}"] = catalogue.environment(settings, "web", pair)
    for name, values in files.items():
        base.write(f"{STATE}/env/{name}.env", catalogue.env_file(values))


def fingerprint(*paths):
    """A short name for the contents of some files: Docker renews a container when it changes."""
    sums = hashlib.sha256()
    for path in paths:
        sums.update(base.read(path, "").encode())
    return sums.hexdigest()[:16]


def apps_fingerprint(kit=KIT):
    """Changes when the API or the web app would start with other settings."""
    return fingerprint(f"{STATE}/env/api.env", f"{STATE}/env/web-a.env", f"{STATE}/public/database.crt", f"{STATE}/public/probe",
                       f"{kit}/compose.yaml", docker.OVERRIDE)


def _oldest_copy(settings):
    """How many days the oldest data goes back that can still come back, from either place: a whole copy goes only when a younger one is old
    enough. Whoever is erased has to stay on the list for longer than that."""
    return max(30, int(settings.get("BACKUP_LOCAL_DAYS"))) + int(settings.get("BACKUP_FULL_DAYS"))


def write_compose_env(settings, state, plan=None):
    """What compose.yaml asks for. `state` says which images each pair runs and which volume is the live database."""
    plan = plan or machine.plan(int(settings.get("DATABASE_POOL_SIZE")))
    pairs = state.get("pairs", {})
    hour = (int(settings.get("BACKUP_HOUR")) - 3) % 24
    values = {
        "COMPOSE_PROJECT_NAME": PROJECT, "QUESTIFY_STATE": STATE, "QUESTIFY_LOGS": LOGS, "QUESTIFY_BACKUPS": BACKUPS,
        "QUESTIFY_WEB_HOST": settings.get("WEB_HOST"), "QUESTIFY_CONSOLE_HOST": settings.get("CONSOLE_HOST"),
        "QUESTIFY_API_HOST": settings.get("API_HOST"), "QUESTIFY_MONITORING_HOST": settings.get("MONITORING_HOST"),
        "QUESTIFY_HTTP_PORT": settings.get("HTTP_PORT"), "QUESTIFY_HTTPS_PORT": settings.get("HTTPS_PORT"),
        "QUESTIFY_IPV6": str(state.get("ipv6", False)).lower(),
        "QUESTIFY_SECOND_PLACE": "on" if "second-place" in settings.on else "off",
        "QUESTIFY_BACKUP_HOUR": hour, "QUESTIFY_BACKUP_FULL_DAYS": settings.get("BACKUP_FULL_DAYS"),
        "QUESTIFY_BACKUP_LIST_DAYS": _oldest_copy(settings) + 5,
        "QUESTIFY_DATABASE_VOLUME": state["volume"],
        "QUESTIFY_RESTORED_VOLUME": (state.get("restored") or {}).get("volume", f"{PROJECT}_nothing-restored"),
        "QUESTIFY_DATABASE_IMAGE": state.get("database_image", "none"),
        "QUESTIFY_MONITORING_IMAGE": state.get("monitoring_image", "none"), "QUESTIFY_TOOL": state.get("tool", "none"),
        **{f"QUESTIFY_{part.upper()}_{pair.upper()}": pairs.get(pair, {}).get(part, "none")
           for part in ("api", "web") for pair in docker.PAIR_PROFILES},
        **{f"QUESTIFY_{part.upper()}_MEMORY": f"{plan[part]}m" for part in ("api", "web", "redis", "keeper", "monitoring", "database")},
        "QUESTIFY_DATABASE_SHARED_MEMORY": f"{plan['database_shared']}m",
        "QUESTIFY_REDIS_SETTINGS": fingerprint(f"{STATE}/redis/redis.conf"),
        "QUESTIFY_DATABASE_SETTINGS": fingerprint(*(f"{STATE}/database/{name}" for name in (
            "postgresql.conf", "pg_hba.conf", "pg_ident.conf", "tls/database.crt"))),
        "QUESTIFY_MONITORING_SETTINGS": fingerprint(f"{STATE}/monitoring/prometheus.yml", f"{STATE}/monitoring/server.rules.yml"),
        # Shorter times for the keeper, only where the kit is being proven (ops/server/proof).
        **{name: value for name, value in os.environ.items() if re.fullmatch(r"KEEPER_(ROUND|COUNT|TEST)_SECONDS", name)},
    }
    base.write(docker.COMPOSE_ENV, "".join(f"{name}={value}\n" for name, value in values.items()))
