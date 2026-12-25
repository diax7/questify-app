"""What every part shares: where things are, how it speaks, files written whole or not at all, one command at a time."""
import contextlib
import datetime
import fcntl
import json
import os
import sys

# Everything lives under these folders. QUESTIFY_ROOT moves them all, so that the kit can be proven beside other work.
ROOT = os.environ.get("QUESTIFY_ROOT", "").rstrip("/")
ETC = f"{ROOT}/etc/questify"
KEYS = f"{ETC}/keys"
STATE = f"{ROOT}/var/lib/questify"
LOGS = f"{ROOT}/var/log/questify"
BACKUPS = f"{STATE}/backups"
RELEASES = f"{STATE}/releases"
PROJECT = os.environ.get("QUESTIFY_PROJECT", "questify")
# The folder this very kit runs from: <release>/ops/server.
KIT = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))

RIYADH = datetime.timezone(datetime.timedelta(hours=3), "Riyadh")
# How long a short question to another program may take, in seconds. A machine at its limits needs more than thirty to start one.
ANSWER_WITHIN = 120


class Stop(Exception):
    """Ends the command with a sentence for the person at the keyboard: what is wrong, and what to do about it."""


def now():
    return datetime.datetime.now(datetime.timezone.utc)


def clock(moment):
    """A moment as people here read it, with the UTC time that logs use."""
    return f"{typed(moment)} Riyadh time"


def typed(moment):
    """A moment as `questify restore` takes it."""
    return f"{moment.astimezone(RIYADH):%Y-%m-%d %H:%M:%S}"


def log(text, limit=10_000_000):
    """Into the log file only. Nothing secret ever gets here: commands take their secrets from files or standard input. A full
    file makes room for a new one; the one before it is kept."""
    path = f"{LOGS}/questify.log"
    with contextlib.suppress(OSError):
        os.makedirs(LOGS, mode=0o755, exist_ok=True)
        if os.path.exists(path) and os.path.getsize(path) > limit:
            os.replace(path, f"{path}.1")
        with open(path, "a", encoding="utf-8", opener=lambda name, flags: os.open(name, flags, 0o600)) as file:
            for line in str(text).splitlines() or [""]:
                file.write(f"{now():%Y-%m-%dT%H:%M:%SZ} {line}\n")


def say(text=""):
    """To the person and into the log."""
    # A closed terminal (a lost connection) must not end an upgrade half-way.
    with contextlib.suppress(OSError, ValueError):
        print(text, flush=True)
    log(text)


def show(text):
    """To the screen only, never into the log: words that name people."""
    print(text, flush=True)


def step(text):
    say(f"{datetime.datetime.now(RIYADH):%H:%M:%S}  {text}")


def read(path, default=None):
    try:
        with open(path, encoding="utf-8") as file:
            return file.read()
    except FileNotFoundError:
        if default is None:
            raise
        return default


def write(path, text, mode=0o600, owner=0):
    """Writes the whole file or none of it, and says whether anything changed. The file never has wider rights in between."""
    if os.path.exists(path) and read(path) == text and (os.stat(path).st_mode & 0o777) == mode:
        with contextlib.suppress(PermissionError):
            os.chown(path, owner, owner)
        return False
    fresh = f"{path}.new"
    with contextlib.suppress(FileNotFoundError):
        os.unlink(fresh)
    handle = os.open(fresh, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(handle, "w", encoding="utf-8") as file:
        os.fchmod(file.fileno(), mode)
        if os.geteuid() == 0:
            os.fchown(file.fileno(), owner, owner)
        file.write(text)
        file.flush()
        os.fsync(file.fileno())
    os.replace(fresh, path)
    return True


def folder(path, mode=0o700, owner=0):
    os.makedirs(path, exist_ok=True)
    os.chmod(path, mode)
    if os.geteuid() == 0:
        os.chown(path, owner, owner)
    return path


def read_settings_file(path):
    """`NAME=value` lines. Everything after the first `=` is the value; quotes around the whole value are taken off."""
    values, problems = {}, []
    for number, raw in enumerate(read(path, "").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        name, equals, value = line.partition("=")
        name, value = name.strip(), value.strip()
        if not equals or not name.replace("_", "").isalnum():
            problems.append(f"line {number} of {path} is not NAME=value")
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if name in values:
            problems.append(f"{name} is written twice in {path}")
        values[name] = value
    return values, problems


def load_state():
    """What is running and since when. Missing on a machine without Questify."""
    return json.loads(read(f"{STATE}/state.json", "{}"))


def save_state(state):
    folder(STATE)
    write(f"{STATE}/state.json", json.dumps(state, indent=2, sort_keys=True) + "\n")


@contextlib.contextmanager
def only_one(what):
    """One changing command at a time. A new version's kit takes the lock over from the one that started it."""
    inherited = os.environ.get("QUESTIFY_LOCK")
    if inherited:
        yield int(inherited)
        return
    folder(STATE)
    handle = os.open(f"{STATE}/lock", os.O_RDWR | os.O_CREAT, 0o600)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        busy = os.read(handle, 200).decode(errors="replace").strip()
        raise Stop(f"Another questify command is still working ({busy}). Wait for it, then run this again.") from None
    os.ftruncate(handle, 0)
    os.pwrite(handle, f"{what}, since {clock(now())}".encode(), 0)
    try:
        yield handle
    finally:
        os.close(handle)


def confirm(question, sure):
    """Asks for a typed yes before something that cannot be undone. `--yes` answers for scripts."""
    if sure:
        return
    if not sys.stdin.isatty():
        raise Stop(f"{question} Add --yes to say so when nobody is at the keyboard.")
    if input(f"{question} Type yes to go on: ").strip().lower() != "yes":
        raise Stop("Nothing was changed.")
