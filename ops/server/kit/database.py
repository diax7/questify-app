"""The database: a new one, who may sign in to it, bringing its tables up to a version, and which versions can read them."""
import base64
import functools
import hashlib
import hmac
import json
import os
import re
import time
import typing

from kit import base, docker, versions
from kit.base import PROJECT, Stop

# Who signs in with which secret. The API's two roles are in the image (db/roles.sql, db/media-roles.sql); the owner of the
# tables runs the migrations and is not a superuser; the copying role has no password and works on the private socket only.
PASSWORDS = {"questify_app": "DATABASE_APP_PASSWORD", "questify_owner": "DATABASE_OWNER_PASSWORD",
             "questify_media_app": "MEDIA_APP_PASSWORD"}
OWN_ROLES = """
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'questify_owner') THEN
    CREATE ROLE questify_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'questify_backup') THEN
    CREATE ROLE questify_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS;
  END IF;
END
$$;
GRANT questify_app TO questify_owner;
GRANT pg_read_all_data, pg_read_all_settings, pg_checkpoint TO questify_backup;
GRANT EXECUTE ON FUNCTION pg_backup_start(text, boolean), pg_backup_stop(boolean), pg_switch_wal(), pg_create_restore_point(text)
  TO questify_backup;
"""
# How many rows every table held, hour by hour (the keeper writes it). In the database, so that every copy holds it too.
COUNTS_TABLE = """
CREATE TABLE IF NOT EXISTS public.questify_counts (at bigint PRIMARY KEY, counts jsonb NOT NULL);
REVOKE ALL ON public.questify_counts FROM PUBLIC;
GRANT SELECT, INSERT, DELETE ON public.questify_counts TO questify_backup;
"""
# Every migration these databases have had: the version that brought it, why a version without it cannot work with it (empty when it
# can), and the moment before. In the database as well: so every copy says which versions can read it, wherever it comes back.
BROUGHT_TABLE = """
CREATE TABLE IF NOT EXISTS public.questify_brought
  (migration text PRIMARY KEY, version text NOT NULL, one_way text NOT NULL, before text NOT NULL);
REVOKE ALL ON public.questify_brought FROM PUBLIC;
"""
MAKE_DATABASES = """
SELECT format('CREATE DATABASE %I OWNER questify_owner', name) FROM unnest(ARRAY['questify', 'questify_media']) AS name
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = name) \\gexec
GRANT CONNECT ON DATABASE questify, questify_media TO questify_backup;
"""
# What a copy made by pgBackRest writes for the way back; none of it belongs in a database that lives.
WAY_BACK_SETTINGS = ("archive_mode", "restore_command", "recovery_target_time", "recovery_target_action", "recovery_target_timeline")


def sql(text, service="database", name="postgres", what=None):
    """Runs SQL as the superuser on the database's private socket. Nobody can do this over the network."""
    return docker.inside(service, "psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", name,
                         stdin=text, what=what or "A question to the database")


def answers(service="database"):
    """Whether the database takes questions now (and is not still replaying changes)."""
    if not docker.is_running(service):
        return False
    try:
        return sql("SELECT pg_is_in_recovery()", service).strip() == "f"
    except docker.Failed:
        return False


def verifier(password, salt=None, rounds=4096):
    """What PostgreSQL itself keeps of a password (SCRAM-SHA-256), so that the password never travels in a statement."""
    salt = salt or os.urandom(16)
    salted = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, rounds)
    stored = hashlib.sha256(hmac.digest(salted, b"Client Key", "sha256")).digest()
    server = hmac.digest(salted, b"Server Key", "sha256")
    salt, stored, server = (base64.b64encode(part).decode() for part in (salt, stored, server))
    return f"SCRAM-SHA-256${rounds}:{salt}${stored}:{server}"


def make_volume(name):
    """A volume Docker Compose does not own: no `down --volumes` can ever throw the database away."""
    if not docker.volume_exists(name):
        docker.run(["docker", "volume", "create", "--label", f"questify.project={PROJECT}", name], what="Making the database's volume")


def holds_a_database(service="database"):
    """Whether the volume of this service holds a PostgreSQL, running or not."""
    done = docker.one_off(service, "sh", "-c", '[ -s "$PGDATA/PG_VERSION" ] && echo yes || echo no', what="Looking into the volume")
    return done.strip() == "yes"


def make():
    docker.one_off("database", "database-init", what="Making the empty database", timeout=900)


def prepare(settings, api_image, service="database"):
    """The roles, their passwords and the two databases. Safe to repeat."""
    roles = docker.once(api_image, "cat", "/srv/db/roles.sql", "/srv/db/media-roles.sql", what="Reading the roles from the API's image")
    passwords = "".join(f"ALTER ROLE {role} PASSWORD '{verifier(settings.get(secret))}';\n" for role, secret in PASSWORDS.items())
    sql(roles + OWN_ROLES + passwords + COUNTS_TABLE + BROUGHT_TABLE + MAKE_DATABASES, service, what="Setting up the database's roles")


def applied(service, name):
    """The migrations a database has had. A new one has no table of them yet."""
    there = sql("SELECT to_regclass('public.schema_migration') IS NOT NULL", service, name).strip()
    return set(sql("SELECT version FROM schema_migration", service, name).split()) if there == "t" else set()


@functools.cache
def all_migrations(api_image):
    """The migrations of an API image: [(name, why a version without it cannot work with it, or "")]."""
    listed = docker.once(api_image, "sh", "-c", "cd /srv && for f in migrations/*.sql media-migrations/*.sql; do "
                         "echo \"${f#*/}|$(sed -n 's/^-- one-way: *//p' \"$f\" | head -n 1)\"; done", what="Reading the migrations")
    return [tuple(line.split("|", 1)) for line in listed.splitlines()]


def _done(service):
    return applied(service, "questify") | applied(service, "questify_media")


def waiting(api_image, service="database"):
    """The migrations an API image brings that a database has not had yet."""
    done = _done(service)
    return [(name, why) for name, why in all_migrations(api_image) if name not in done]


class Cannot(typing.NamedTuple):
    """Why a version cannot work with a database, the version that can, and the moment before the tables became so (empty: nobody knows)."""
    why: str
    needs: str
    before: str


def unreadable(api_image, service="database"):
    """None when a version can work with a database, else a Cannot. Migrations it does not know are no trouble, unless one says that a
    version without it cannot work with it (docs/RELEASE.md, "Going back"): that is how a version goes on after `rollback`, or after
    the next one failed."""
    strange = _done(service) - {name for name, _ in all_migrations(api_image)}
    if not strange:
        return None
    rows = sql("SELECT coalesce(json_agg(json_build_array(migration, version, one_way, before)), '[]') FROM questify_brought", service)
    brought = {name: facts for name, *facts in json.loads(rows)}
    found = [(name, *brought.get(name, ("", "a newer version of Questify made it", ""))) for name in sorted(strange)]
    found = [one for one in found if one[2]]
    if not found:
        return None
    return Cannot("; ".join(f"{name}: {why}" for name, _, why, _ in found),
                  max((version for _, version, _, _ in found if version), key=versions.age, default=""),
                  min((before for *_, before in found if before), default=""))


def _write_down(version, before, service):
    """Who brings the migrations that come now, and what they mean for other versions. Before they run: there must be no moment in the
    copies whose tables nobody can judge."""
    rows = [[name, version["version"], why, before] for name, why in waiting(version["api"], service)]
    if rows:
        listed = json.dumps(rows).replace("'", "''")
        sql("INSERT INTO questify_brought (migration, version, one_way, before) SELECT one ->> 0, one ->> 1, one ->> 2, one ->> 3 "
            f"FROM jsonb_array_elements('{listed}') AS one ON CONFLICT (migration) DO UPDATE "
            "SET version = excluded.version, one_way = excluded.one_way, before = excluded.before", service)


def _owner_urls(settings, host):
    """The addresses of another database than the live one, for a one-off job. They travel by name, never on a command line."""
    from kit.catalogue import database_url  # noqa: PLC0415 (the catalogue does not need the database)
    if host == "database":
        return {}
    owner = settings.get("DATABASE_OWNER_PASSWORD")
    return {"DATABASE_ADMIN_URL": database_url("questify_owner", owner, "questify", host),
            "MEDIA_DATABASE_ADMIN_URL": database_url("questify_owner", owner, "questify_media", host),
            "DATABASE_URL": database_url("questify_app", settings.get("DATABASE_APP_PASSWORD"), "questify", host),
            "MEDIA_DATABASE_URL": database_url("questify_media_app", settings.get("MEDIA_APP_PASSWORD"), "questify_media", host)}


def migrate(settings, version, before="", host="database"):
    """Brings the tables of both databases up to a version (see install.live_facts), and proves the API's roles and their limits. `before`
    is the moment to go back to when they have to be as they were. Exit 75 means a clash with live traffic that was rolled back whole: it
    is run again, as docs/RUNBOOK.md says."""
    cannot = unreadable(version["api"], host)
    if cannot:
        raise Stop(f"{version['version']} cannot work with these tables ({cannot.why}). It takes {cannot.needs or 'a newer version'}.")
    _write_down(version, before, host)
    urls, image = _owner_urls(settings, host), version["api"]
    for series in ((), ("--media",)):
        for attempt in range(1, 6):
            try:
                docker.tool("node", "migrate.cjs", *series, image=image, environment=urls, what="A migration")
                break
            except docker.Failed as failed:
                if failed.code != 75 or attempt == 5:
                    raise
            base.step("A migration met live traffic and was rolled back; trying again in a minute")
            time.sleep(60)
        said = docker.tool("node", "migrate.cjs", *series, "--verify", image=image, environment=urls,
                           what="Checking the API's role")
        if not _last_json(said).get("ok"):
            raise Stop(f"The API's role does not have exactly the rights it should: {said.strip()[-600:]}")


def _last_json(text):
    for line in reversed(text.splitlines()):
        if line.startswith("{"):
            return json.loads(line)
    return {}


def make_it_live(service="restored"):
    """Takes out what the way back wrote, so that this database keeps its changes again from its next start. The first thing it
    sends to the copies then is the note of where its line of history begins: without it nothing after today comes back."""
    sql("".join(f"ALTER SYSTEM RESET {name};\n" for name in WAY_BACK_SETTINGS), service)
    docker.inside(service, "sh", "-c", 'cd "$PGDATA/pg_wal" && for note in *.history; do [ ! -e "$note" ] || '
                  'touch "archive_status/$note.ready"; done', what="Noting where its line of history begins")


def erase_again(ids, settings, host, api_image):
    """Erases the people again who were erased after the moment a database was brought back to, and proves that no player of them is left:
    docs/RUNBOOK.md, "Re-apply erasures after a restore (T-708, ADR-484)"."""
    if not ids:
        base.say("          Nobody was erased.")
        return
    listed = _listed(ids)
    staff = sql(f"SELECT id FROM staff_user WHERE id IN ({listed})", host, "questify").split()
    players = [one for one in ids if one not in staff]
    said = docker.tool("sh", "-c", "cat >/tmp/erased && node staff.cjs reapply-erasures /tmp/erased", stdin="\n".join(players) + "\n",
                       image=api_image, environment=_owner_urls(settings, host), what="Erasing players again").strip().splitlines()[-1]
    left = sql(f"SELECT count(*) FROM player WHERE id IN ({listed}) AND status <> 'deleted'", host, "questify").strip()
    if left != "0":
        raise Stop(f"{left} erased players are still in the database that was brought back. It must not go live: throw it away with "
                   "`questify restore --drop` and tell the developers.")
    base.say(f"          Players: {said}")
    if staff:
        _erase_staff_again(staff, settings, host, api_image)


def _listed(ids):
    return ",".join(f"'{one}'" for one in ids if re.fullmatch(r"[0-9a-f-]{36}", one))


def _erase_staff_again(ids, settings, host, api_image):
    """The staff command takes an address. It refuses the owner of an organizer and the last platform owner, as it should: somebody
    has to hand that over first, on the live site."""
    still_there = f"FROM staff_user WHERE id IN ({_listed(ids)}) AND email NOT LIKE '%@deleted.invalid'"
    emails = sql(f"SELECT email {still_there}", host, "questify").split()
    if emails:
        docker.tool("sh", "-c", 'while read -r email; do node staff.cjs erase "$email" --reason "Erased again after a restore" '
                    "--by server </dev/null >/dev/null 2>&1; done; true", stdin="\n".join(emails) + "\n", private=True,
                    image=api_image, environment=_owner_urls(settings, host), what="Erasing staff again")
    left = sql(f"SELECT id {still_there}", host, "questify").split()
    base.say(f"          Staff: erased again: {len(emails) - len(left)}; already erased: {len(ids) - len(emails)}.")
    if left:
        base.say(f"WARNING: these accounts of the staff were erased, and are back: {', '.join(left)}. Each owns an organizer in this "
                 "database, or is its last platform owner. When it is live, hand that over and erase them again: "
                 "docs/RUNBOOK.md, \"Staff sign-in\".")
