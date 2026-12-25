"""What a person does by hand: the accounts of the staff, a test alert, the recovery kit."""
import io
import os
import re
import secrets
import subprocess
import tarfile
import time

from kit import base, catalogue, docker, versions
from kit.base import ETC, Stop
from kit.shapes import CHECKS

REASON = "First platform owner, made on the server by the person who runs it"
# What the name of a trial alert begins with. ops/monitoring/stack/alertmanager.yml.in sends such an alert on a way of its own.
TEST_ALERT = "QuestifyTestAlert"


def _one_row(question, email):
    """One answer about one account. The address goes in as a psql variable, which quotes it."""
    return docker.inside("database", "psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "questify",
                         stdin=f"\\set email '{email}'\n{question}\n").strip()


def staff(*words):
    """The API's own command for the people behind the game (docs/RUNBOOK.md, "Staff sign-in"). Its words and its answers hold
    addresses of people, so they go through standard input and to the screen, never into the log or the list of running programs."""
    if words and words[0] == "reapply-erasures":
        raise Stop("`questify restore` does that by itself.")
    if not base.load_state().get("live"):
        raise Stop("Questify is not installed here yet: questify install")
    try:
        said = docker.tool("xargs", "-0", "node", "staff.cjs", stdin="\0".join(words), private=True, what="The staff command")
    except docker.Failed as failed:
        base.show(failed.output)
        raise Stop("That did not work, or not wholly: read the lines above.") from None
    base.show(said.strip())


def first_admin(email):
    """The existing way (docs/RUNBOOK.md): an account with a mailed link, and the platform role once its owner has signed in.
    Two steps on purpose: a typing mistake in the address must not make a stranger the owner of the platform."""
    email = email.strip().lower()
    if CHECKS["email"](email) or "'" in email or "\\" in email:
        raise Stop("That is not an email address: questify first-admin <your email>")
    if not base.load_state().get("live"):
        raise Stop("Questify is not installed here yet: questify install")
    settings = catalogue.load()
    known = _one_row("SELECT platform_role || ' ' || (EXISTS (SELECT 1 FROM staff_session s WHERE s.staff_user_id = u.id))"
                     " FROM staff_user u WHERE u.email = :'email';", email)
    page = f"https://{settings.get('WEB_HOST')}{catalogue.port_of(settings)}/en/sign-in"
    if not known:
        staff("create", email)
        base.say(f"Open the link in that mail, choose a password and sign in at {page}.\nThen run this command once more: it makes the "
                 "account a platform owner.")
        return
    role, signed_in = known.split()
    if role == "admin":
        base.say("That account is a platform owner already; nothing was changed.")
    elif signed_in != "true":
        base.say(f"The account is there, but nobody has signed in with it yet. Open the link in the mail, sign in at {page}, then run this "
                 "command once more. (No mail? Ask for a new link with \"forgot password\" on that page.)")
    else:
        staff("grant-admin", email, "--reason", REASON, "--by", "server")
        base.say(f"The staff console: https://{settings.get('CONSOLE_HOST')}{catalogue.port_of(settings)}/")


# ---- a test alert -----------------------------------------------------------------------------------------------------

def _sent():
    """How many messages each way out has sent and failed to send so far: {("email", "total"): n, …}."""
    page = docker.inside("monitoring", "wget", "-q", "-O", "-", "http://127.0.0.1:9093/metrics", timeout=base.ANSWER_WITHIN)
    found = {}
    for kind, labels, value in re.findall(r"^alertmanager_notifications(_failed)?_total\{([^}]*)\} (\S+)$", page, re.M):
        way = re.search(r'integration="(\w+)"', labels)[1]
        key = (way, "failed" if kind else "total")
        found[key] = found.get(key, 0) + float(value)
    return found


def test_alert(seconds=150):
    """One alert through the real way: the alert program, the mail server, the webhook. A person must see it arrive."""
    settings = catalogue.load()
    ways = {"email": "alert-email" in settings.on, "webhook": "alert-webhook" in settings.on}
    if not any(ways.values()):
        raise Stop("No way to reach a person is set up: fill in ALERT_SMTP_HOST and the four beside it, or ALERT_WEBHOOK_URL.")
    before = _sent()
    name = f"{TEST_ALERT}{secrets.token_hex(2)}"
    docker.inside("monitoring", "amtool", "--alertmanager.url=http://127.0.0.1:9093", "alert", "add", f"alertname={name}", "severity=page",
                  "--annotation=summary=A test from the server: alerts reach you. Nothing is wrong.",
                  "--annotation=runbook=docs/SERVER.md#alerts", what="Handing over the test alert")
    base.say(f"{name} is on its way (about half a minute).")
    end, left = time.monotonic() + seconds, {way for way, on in ways.items() if on}
    failed = set()
    while left and time.monotonic() < end:
        time.sleep(3)
        now = _sent()
        failed |= {way for way in left if now.get((way, "failed"), 0) > before.get((way, "failed"), 0)}
        left -= {way for way in left if now.get((way, "total"), 0) > before.get((way, "total"), 0) and way not in failed}
        if failed & left:
            break
    names = {"email": "the mail server", "webhook": "the webhook"}
    for way in sorted(way for way, on in ways.items() if on and way not in left):
        base.say(f"  {names[way]} took it. Now look: did the message arrive?")
    if left:
        lines = [f"    {line[:400]}" for line in docker.last_lines("monitoring", 60) if "level=ERROR" in line or "level=WARN" in line][-3:]
        raise Stop(f"{' and '.join(names[way] for way in sorted(left))} did not take it.\n" + "\n".join(lines or ["  See: docker logs"]))


# ---- the recovery kit -------------------------------------------------------------------------------------------------

READ_ME = """Questify's recovery kit, made on {when} while {version} was live.
It holds /etc/questify: the settings, the secrets and the key files. Without them the copies of the data cannot be read.
How to use it: docs/SERVER.md, "The recovery kit". Bring the data back with {version} or a newer version.
"""


def recovery_kit(path):
    """Everything in /etc/questify in one locked file. The passphrase is shown once and written nowhere."""
    if os.path.exists(path):
        raise Stop(f"{path} exists already; choose another name.")
    if not base.read(catalogue.SECRETS, ""):
        raise Stop("There is nothing to keep yet: questify install")
    state = base.load_state()
    version = state.get("pairs", {}).get(state.get("live"), {}).get("version") or state.get("kit", "no version")
    packed = io.BytesIO()
    with tarfile.open(fileobj=packed, mode="w:gz") as tar:
        text = READ_ME.format(when=base.clock(base.now()), version=version).encode()
        facts = tarfile.TarInfo("READ-ME.txt")
        facts.size = len(text)
        tar.addfile(facts, io.BytesIO(text))
        tar.add(ETC, "questify")
    words = "-".join(secrets.token_hex(3) for _ in range(6))
    base.write(path, _openssl("-e", words, packed.getvalue()).decode(), 0o600)
    base.say(f"The recovery kit is in {path}. Copy it off this machine now (scp), then delete it here.")
    # To the screen only: the log must not know it.
    print(f"\n  Passphrase:  {words}\n\nWrite it down and keep it somewhere else than the file. It is not shown again.", flush=True)


def _openssl(direction, passphrase, data):
    """AES-256 with a slow key, by the openssl every Ubuntu has. The passphrase goes in through a pipe, never as an argument."""
    ours, theirs = os.pipe()
    os.write(theirs, f"{passphrase}\n".encode())
    os.close(theirs)
    try:
        done = subprocess.run(["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", "600000", "-md", "sha256", "-base64", direction,
                               "-pass", f"fd:{ours}"], input=data, capture_output=True, pass_fds=[ours], check=False)
    except FileNotFoundError:
        raise Stop("openssl is missing: sudo apt-get install -y openssl") from None
    finally:
        os.close(ours)
    if done.returncode:
        raise Stop("The passphrase does not open this file." if direction == "-d" else "The recovery kit could not be locked.")
    return done.stdout


def open_recovery_kit(path, ask):
    """On a new machine: puts /etc/questify back. Never over settings that are there."""
    if base.read(catalogue.SECRETS, ""):
        raise Stop(f"{catalogue.SECRETS} is there already. A recovery kit is opened on a new machine only.")
    if not os.path.exists(path):
        raise Stop(f"{path} is not here.")
    opened = _openssl("-d", ask("The passphrase: ").strip(), base.read(path).encode())
    try:
        tar = tarfile.open(fileobj=io.BytesIO(opened), mode="r:gz")
    except tarfile.TarError:
        raise Stop("The passphrase does not open this file.") from None
    with tar:
        base.folder(ETC)
        for member in tar.getmembers():
            name = member.name.partition("/")[2]
            if not member.isfile() or not name or ".." in name.split("/"):
                continue
            target = f"{ETC}/{name}"
            base.folder(os.path.dirname(target))
            base.write(target, tar.extractfile(member).read().decode(), 0o600)
        base.say(tar.extractfile("READ-ME.txt").read().decode().strip())
    here = versions.this_release()
    base.say(f"\n{ETC} is back. Next: questify check" + ("" if here else ", then questify restore latest --from second"))
