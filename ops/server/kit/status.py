"""status: one page that says whether everything is well, and what is not."""
import http.client
import json
import time

from kit import base, catalogue, copies, docker, door, machine, pairs, people
from kit.base import Stop
from kit.install import live_facts

PARTS = {"database": "The database", "redis": "The rankings (Redis)", "keeper": "The keeper of the copies", "edge": "The door",
         "monitoring": "The dashboard and alerts"}


class Page:
    """Collects the lines; anything that is not well makes the command end with 1."""

    def __init__(self):
        self.well = True

    def title(self, text):
        base.say(f"\n{text}")

    def line(self, good, name, text):
        self.well = self.well and good is not False
        base.say(f"  {'ok  ' if good else 'BAD ' if good is False else '    '} {name:<31} {text}")


def ago(seconds):
    """How long ago, roughly: 40 seconds, 12 minutes, 3 hours, 5 days."""
    for size, word in ((86400, "days"), (3600, "hours"), (60, "minutes")):
        if seconds >= 2 * size:
            return f"{int(seconds // size)} {word} ago"
    return f"{int(max(seconds, 0))} seconds ago"


def status():
    state = base.load_state()
    if not state.get("live"):
        raise Stop("Questify is not installed here yet: questify check, then questify install")
    settings, page = catalogue.load(), Page()
    _versions(state)
    _site(settings, page)
    _parts(settings, state, page)
    _copies(settings, page)
    _machine(page)
    _alerts(settings, page)
    off = [feature["title"] for feature, _ in settings.off()]
    page.title("Switched off" if off else "Everything is switched on")
    if off:
        base.say(f"       {', '.join(off)} (questify check says what each needs)")
    _waiting(state)
    base.say("\nEverything is well." if page.well else
             "\nSomething needs you: the lines that begin with BAD (docs/SERVER.md, \"When something breaks\").")
    return 0 if page.well else 1


def _versions(state):
    now, before = live_facts(state), state.get("previous")
    base.say(f"Questify {now['version']} (commit {now['commit'][:12]}) is live, on pair {state['live']}")
    if before:
        way = "questify rollback returns to it"
        if before.get("one_way"):
            way = f"it cannot work with today's tables ({before['one_way']}); questify rollback says what brings it back"
        base.say(f"  Before it: {before['version']}; {way}")
    for one in state.get("history", [])[-5:]:
        base.say(f"  {one['at'].replace('T', ' ').rstrip('Z')} UTC  {one['what']} ({one['version']})")


def _site(settings, page):
    page.title("Seen from the door")
    for name, path, what in door.VISITS:
        began = time.monotonic()
        try:
            code, _ = door.ask(settings, name, path)
            page.line(code == 200, what, f"answered {code} in {(time.monotonic() - began) * 1000:.0f} ms")
        except (door.NoCertificate, OSError, http.client.HTTPException) as error:
            page.line(False, what, f"no answer ({type(error).__name__})")
    for name in ("WEB_HOST", "CONSOLE_HOST", "API_HOST"):
        found = door.certificate(settings, name)
        days = (found - time.time()) / 86400 if not isinstance(found, str) else 0
        page.line(days > 10, f"certificate of {name}", f"good for {days:.0f} more days" if days else found)


def _parts(settings, state, page):
    page.title("The parts")
    wanted = [(name, "The API" if name.startswith("api") else "The website") for name in pairs.containers(state["live"])]
    wanted += [(name, words) for name, words in PARTS.items() if name != "monitoring" or "monitoring" in settings.on]
    for service, words in wanted:
        facts = docker.container(service)
        if not facts:
            gone = service == "database" and not docker.volume_exists(state["volume"])
            page.line(False, words, "is gone with its data: questify restore latest" if gone else "is not there: questify install")
            continue
        health, again = facts["State"].get("Health", {}).get("Status", facts["State"]["Status"]), facts["RestartCount"]
        page.line(health == "healthy", words, health + (f", started again by itself {again} times" if again else ""))
        if health != "healthy":
            base.say(docker.tail(service, 5))


def _copies(settings, page):
    page.title("The copies of the data")
    numbers, now = copies.numbers(), time.time()
    if not numbers:
        page.line(False, "their keeper", "does not answer, so nothing is known about them here")
        return
    wanted = [(place, *one) for place in copies.places(settings) for one in (("changes", "every change up to", 300),
                                                                             ("copy", "newest whole copy", 26 * 3600))]
    for place, kind, words, limit in [*wanted, ("local", "list", "list of erased people", 300)]:
        at = numbers.get(f'questify_backup_last_success_seconds{{place="{place}",kind="{kind}"}}', 0)
        page.line(bool(at) and now - at < limit, f"{place}: {words}", ago(now - at) if at else "never")
    tested = numbers.get("questify_restore_test_last_seconds", 0)
    good = numbers.get("questify_restore_test_ok", 0) == 1
    page.line(None if not tested else good, "weekly restore test", f"{'passed' if good else 'FAILED'} {ago(now - tested)}" if tested
              else "has not run yet (it runs by itself within a day)")


def _machine(page):
    page.title("This machine")
    size, free = machine.disk()
    page.line(free > size * 0.1, "disk", f"{free / machine.GB:.0f} GB of {size / machine.GB:.0f} GB free")
    if base.read("/var/run/reboot-required", ""):
        page.line(None, "system updates", "wait for a restart of the machine; choose a quiet hour (everything starts again by itself)")


def _alerts(settings, page):
    if "monitoring" not in settings.on:
        return
    page.title("Alerts")
    try:
        found = json.loads(docker.inside("monitoring", "amtool", "--alertmanager.url=http://127.0.0.1:9093", "alert", "query", "-o", "json",
                                         timeout=base.ANSWER_WITHIN))
    except (Stop, ValueError):
        page.line(False, "alerts", "the alert program does not answer")
        return
    serious = [one for one in found if one["labels"].get("severity") != "info"
               and not one["labels"]["alertname"].startswith(people.TEST_ALERT)]
    if not serious:
        page.line(True, "alerts", "none")
    for name in sorted({one["labels"]["alertname"] for one in serious}):
        alike = [one for one in serious if one["labels"]["alertname"] == name]
        page.line(False, name, alike[0]["annotations"].get("summary", "") + (f" ({len(alike)} times)" if alike[1:] else ""))


def _waiting(state):
    """What a person started and has not finished."""
    if state.get("restored"):
        base.say(f"\nA database brought back from {state['restored']['name']} is waiting: questify restore --go-live, or --drop.")
    for old in state.get("old_volumes", []):
        if docker.volume_exists(old["volume"]):
            until = old["until"].replace("T", " ").rstrip("Z")
            base.say(f"\nAn old database (live until {until} UTC) is kept: docker volume rm {old['volume']}")
