"""The settings: what was typed into /etc/questify/settings.env, the key files beside it, the secrets made on this machine,
and what each container gets from them. The one list of all of them is ops/server/settings.json."""
import base64
import json
import secrets as random
import urllib.parse

from kit import base, shapes
from kit.base import ETC, KEYS, KIT, Stop

SETTINGS = f"{ETC}/settings.env"
SECRETS = f"{ETC}/secrets.env"
# The network name of the edge's inner door for the API's numbers (edge/Caddyfile, @REPORT_PORT@).
REPORT_PORT = 8444

SECTIONS = {
    "WEB_HOST": "Names: point each of them at this machine (DNS) before you install",
    "MAIL_FROM": "Email: sign-in codes and links",
    "MSEGAT_USERNAME": "SMS: sign-in codes",
    "APNS_KEY_ID": "Phones: messages, genuine-app checks, store buttons",
    "BACKUP_S3_ENDPOINT": "The second place for the copies of the data",
    "ALERT_SMTP_HOST": "Alerts: at least one way to reach a person",
    "IMAGES": "This machine",
}


class Settings:
    """Everything known, and what is wrong or missing with it."""

    def __init__(self, catalogue):
        self.entries = catalogue["settings"]
        self.features = {feature["key"]: feature for feature in catalogue["features"]}
        self.never = catalogue["never"]
        self.values = {}
        self.on = set()
        self.problems = []

    def get(self, name, default=""):
        return self.values.get(name) or default

    def problem(self, name, sentence):
        self.problems.append((name, sentence))

    def needing(self, need):
        return [entry for entry in self.entries if entry["need"] == need and entry["from"] in ("person", "key file")]

    def off(self):
        """The features that are off, and what turning each on needs."""
        for key, feature in self.features.items():
            if key not in self.on:
                yield feature, [where(entry) for entry in self.needing(key)]


def where(entry):
    return f"keys/{entry['name']}" if entry["from"] == "key file" else entry["name"]


def catalogue(kit=KIT):
    return json.loads(base.read(f"{kit}/settings.json"))


def load():
    """Reads everything and checks it. Never stops: the caller decides what the problems mean."""
    settings = Settings(catalogue())
    typed, wrong = base.read_settings_file(SETTINGS)
    kept, also_wrong = base.read_settings_file(SECRETS)
    for sentence in wrong + also_wrong:
        settings.problem("", sentence)
    _take(settings, typed, kept)
    _features(settings)
    _together(settings)
    return settings


def _take(settings, typed, kept):
    known = {entry["name"]: entry for entry in settings.entries}
    for name, value in typed.items():
        if name in settings.never:
            settings.problem(name, f"does not belong here. {settings.never[name]}")
        elif name in known and known[name]["from"] != "person":
            settings.problem(name, "is not yours to set: the kit fills it in by itself")
        # An empty line of a name nobody knows here was put there by a newer version that did not stay.
        elif name not in known and value:
            settings.problem(name, "is not a setting of this version: a typing mistake? (If a newer version asked for it, put a # before "
                             "the line until that one is installed.)")
    for name in kept:
        # A secret nobody knows here was made by a newer version that did not stay, and will be asked for again.
        if name in known and known[name]["from"] not in ("made here", "rotation"):
            settings.problem(name, f"does not belong in {SECRETS}")
    for name, entry in known.items():
        value = {"person": typed, "made here": kept, "rotation": kept}.get(entry["from"], {}).get(name, "")
        if entry["from"] == "key file":
            value = base.read(f"{KEYS}/{name}", "").strip()
        if value:
            sentence = shapes.CHECKS[entry["shape"]](value)
            if sentence:
                settings.problem(where(entry), sentence)
        settings.values[name] = value or entry.get("default", "")


def _features(settings):
    """A feature is on when all it needs is there, off when nothing is, and a problem in between."""
    for entry in settings.needing("always"):
        if not settings.get(entry["name"]):
            settings.problem(where(entry), f"is missing. {entry['about']}")
    for key, feature in settings.features.items():
        needs = settings.needing(key)
        missing = [where(entry) for entry in needs if not settings.get(entry["name"])]
        if not missing:
            settings.on.add(key)
        elif len(missing) < len(needs):
            settings.problem(missing[0], f"is missing: \"{feature['title']}\" needs {', '.join(map(where, needs))}")
    if settings.get("BACKUP_SECOND_PLACE") == "off":
        settings.on.discard("second-place")
    elif "second-place" not in settings.on and not any(where(e) in dict(settings.problems) for e in settings.needing("second-place")):
        settings.problem("BACKUP_S3_ENDPOINT", "is missing: the copies need a second place outside this machine "
                         "(for a trial only, BACKUP_SECOND_PLACE=off runs without one)")


def _together(settings):
    """What a single value cannot show."""
    get = settings.get
    hosts = [name for name in ("WEB_HOST", "CONSOLE_HOST", "API_HOST", "MONITORING_HOST") if get(name)]
    if len({get(name) for name in hosts}) < len(hosts):
        settings.problem("", f"{', '.join(hosts)} must all be different names")
    if get("MSEGAT_PROMO_SENDER") and get("MSEGAT_PROMO_SENDER").strip().lower() == get("MSEGAT_SENDER").strip().lower():
        settings.problem("MSEGAT_PROMO_SENDER", "must not be MSEGAT_SENDER: invitations go only from the registered \"-AD\" name")
    if bool(get("site.crt")) != bool(get("site.key")):
        settings.problem("keys/site.crt", "and keys/site.key go together")
    if get("HTTP_PORT") == get("HTTPS_PORT"):
        settings.problem("HTTPS_PORT", "must differ from HTTP_PORT")
    if "monitoring" not in settings.on and settings.on & {"alert-email", "alert-webhook"}:
        settings.problem("MONITORING_HOST", "is missing: alerts are sent by the dashboard, which needs a name")
    if get("ALERT_WEBHOOK_TOKEN") and "alert-webhook" not in settings.on:
        settings.problem("ALERT_WEBHOOK_URL", "is missing, but its token is there")
    for secret in ("AUTH", "REWARD_CODE"):
        _rotation(settings, secret)
    names = {}
    for entry in settings.entries:
        if entry.get("shape") == "secret" and get(entry["name"]):
            other = names.setdefault(get(entry["name"]), entry["name"])
            if other != entry["name"]:
                settings.problem(entry["name"], f"must differ from {other}: each secret has its own value")


def _rotation(settings, name):
    get = settings.get
    previous, previous_id = f"{name}_PREVIOUS_SECRET", f"{name}_PREVIOUS_KEY_ID"
    if bool(get(previous)) != bool(get(previous_id)):
        settings.problem(previous, f"and {previous_id} go together: both during a rotation, or neither")
    elif get(previous) and get(previous_id) == get(f"{name}_KEY_ID"):
        settings.problem(previous_id, f"must differ from {name}_KEY_ID")


# ---- files ------------------------------------------------------------------------------------------------------------

def _lines(entry):
    yield f"# {entry['about']}."
    if "default" in entry:
        yield f"# Without it: {entry['default']}"
    if "example" in entry:
        yield f"# Example: {entry['example']}"
    yield f"{entry['name']}="


def write_settings_file():
    """Makes settings.env with every name in it, or adds the names a newer version brought. Never touches what is there."""
    base.folder(ETC)
    base.folder(KEYS)
    entries = [entry for entry in catalogue()["settings"] if entry["from"] == "person"]
    here = base.read(SETTINGS, "")
    if here:
        present, _ = base.read_settings_file(SETTINGS)
        missing = [entry for entry in entries if entry["name"] not in present]
        if not missing:
            return None
        text = here.rstrip("\n") + "\n\n# ---- New in this version\n"
        for entry in missing:
            text += "\n" + "\n".join(_lines(entry)) + "\n"
        base.write(SETTINGS, text)
        return "added"
    text = ("# The settings of Questify on this machine (docs/SERVER.md). Fill in what you have and leave the rest empty: an empty\n"
            "# line turns a feature off, and `questify check` says which. Key files go into /etc/questify/keys/ under these names:\n")
    text += "".join(f"#   {e['name']:<20} {e['about']}\n" for e in catalogue()["settings"] if e["from"] == "key file")
    for entry in entries:
        if entry["name"] in SECTIONS:
            text += f"\n# ==== {SECTIONS[entry['name']]}\n"
        text += "\n" + "\n".join(_lines(entry)) + "\n"
    base.write(SETTINGS, text)
    return "made"


def make_secrets(bcrypt, had):
    """Makes the secrets this version needs and this machine has never had. One it has had and that is gone is never made anew: the
    data was locked with the old one. `had` are their names (None: nobody noted them, so any may be such a one). Returns the names of
    all it has had now, and of those just made."""
    kept, _ = base.read_settings_file(SECRETS)
    names = [e["name"] for e in catalogue()["settings"] if e["from"] == "made here"]
    missing = [name for name in names if not kept.get(name)]
    lost = [name for name in missing if had is None or name in had]
    if lost:
        raise Stop(f"{SECRETS} lacks {', '.join(lost)}, but this machine already holds data that was locked with it. "
                   "Bring the file back from your recovery kit (docs/SERVER.md, \"The recovery kit\").")
    everything = sorted({*names, *(had or [])})
    if not missing:
        return everything, []
    for name in missing:
        if name != "METRICS_PASSWORD_HASH":
            kept[name] = random.token_urlsafe(36)
    if any(name.startswith("METRICS_PASSWORD") for name in missing):
        kept["METRICS_PASSWORD_HASH"] = bcrypt(kept["METRICS_PASSWORD"])
    text = ("# Made on this machine by `questify install`. Never change or lose these: the copies, the reward codes and the printed\n"
            "# QR codes are locked with them. `questify recovery-kit` puts them in one locked file to keep elsewhere.\n")
    base.write(SECRETS, text + "".join(f"{name}={value}\n" for name, value in kept.items()))
    return everything, missing


# ---- what each container gets -----------------------------------------------------------------------------------------

def _one_line(entry, value):
    """Key files reach a container as one line: JSON without line breaks, the Apple key as base64."""
    if entry["shape"] in ("google-key", "firebase-key"):
        return json.dumps(json.loads(value), separators=(",", ":"))
    if entry["shape"] == "apple-key":
        return base64.b64encode(value.encode() + b"\n").decode()
    return value


def database_url(role, password, name, host="database"):
    return (f"postgres://{role}:{urllib.parse.quote(password, safe='')}@{host}:5432/{name}"
            "?sslmode=verify-full&sslrootcert=/run/questify/database.crt")


def _worked_out(settings, container, pair):
    get = settings.get
    web, console, api = (f"https://{get(name)}{port_of(settings)}" for name in ("WEB_HOST", "CONSOLE_HOST", "API_HOST"))
    monitoring = "monitoring" in settings.on
    credentials = base64.b64encode(f"questify-metrics:{get('METRICS_PASSWORD')}".encode()).decode()
    values = {
        "DATABASE_URL": database_url("questify_app", get("DATABASE_APP_PASSWORD"), "questify"),
        "MEDIA_DATABASE_URL": database_url("questify_media_app", get("MEDIA_APP_PASSWORD"), "questify_media"),
        "REDIS_URL": f"redis://:{urllib.parse.quote(get('REDIS_PASSWORD'), safe='')}@redis:6379",
        "DASHBOARD_ORIGIN": web,
        "CONSOLE_ORIGIN": console,
        "MEDIA_ORIGIN": api,
        "MEDIA_HOST": api.removeprefix("https://"),
        "API_ORIGIN": f"http://api-{pair}:3000",
        "TELEMETRY_EXPORTER": "otlp" if monitoring else "off",
        "OTEL_EXPORTER_OTLP_ENDPOINT": f"https://{get('MONITORING_HOST')}:{REPORT_PORT}/api/v1/otlp" if monitoring else "",
        "OTEL_EXPORTER_OTLP_HEADERS": f"authorization=Basic%20{urllib.parse.quote(credentials, safe='')}" if monitoring else "",
        "GF_SERVER_ROOT_URL": f"https://{get('MONITORING_HOST')}{port_of(settings)}/grafana/",
    }
    return {e["name"]: values[e["name"]] for e in settings.entries if e["from"] == "worked out" and container in e["to"]}


def port_of(settings):
    return "" if settings.get("HTTPS_PORT") == "443" else f":{settings.get('HTTPS_PORT')}"


def environment(settings, container, pair="a"):
    """The settings of one container (api, web, monitoring) under the names it reads them by; empty ones are left out."""
    values = _worked_out(settings, container, pair)
    for entry in settings.entries:
        if entry["from"] == "worked out" or (entry["need"] in settings.features and entry["need"] not in settings.on):
            continue
        for target in entry.get("to", []):
            name, _, there = target.partition(":")
            if name != container:
                continue
            value = entry.get("value", settings.get(entry["name"]))
            value = value[container] if isinstance(value, dict) else value
            values[there or entry["name"]] = _one_line(entry, value) if value and entry["from"] == "key file" else value
    return {name: value for name, value in sorted(values.items()) if value}


def env_file(values):
    """Docker takes these lines as they are: no quotes, no line breaks."""
    for name, value in values.items():
        if "\n" in value:
            raise Stop(f"{name} holds a line break, which no container setting can.")
    return "".join(f"{name}={value}\n" for name, value in values.items())
