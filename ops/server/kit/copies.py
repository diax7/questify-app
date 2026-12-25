"""The copies of the data: the first ones, one right now, and how old the newest are (docs/SERVER.md, "Copies of the data").
The keeper (ops/server/database/keeper) makes them; pgBackRest stores them, encrypted, in the local and the second place."""
import datetime
import json
import re

from kit import base, docker
from kit.base import Stop

NUMBERS = {"local": "1", "second": "2"}
# How long the keeper lets somebody wait for a job that is at work (ops/server/database/keeper).
PATIENCE = 7200
IN_WORDS = {"local": "on this machine", "second": "in the second place"}


def places(settings):
    return ["local", "second"] if "second-place" in settings.on else ["local"]


def _keeper(*command, **options):
    """In the keeper when it runs, else in a container of its own."""
    if docker.is_running("keeper"):
        return docker.inside("keeper", *command, **options)
    return docker.one_off("keeper", *command, **options)


def _without(place, install_first=True):
    """How to go on when it is only the second place that does not answer."""
    if place != "second":
        return ""
    return ("\n  To go on without it for now: write BACKUP_SECOND_PLACE=off into settings.env, " +
            ("run `questify install`, " if install_first else "") + "then this again.\n"
            "  When it answers again: take that line out and run `questify install`.")


def _in_every_place(*command, **options):
    """A job for all places. When it is only the second one that does not work, the sentence says how to go on without it."""
    try:
        return docker.inside("keeper", *command, **options)
    except docker.Failed as failed:
        away = re.search(r"\bsecond place (FAILED|did not|does not show)|\brepo2\b", failed.output)
        raise Stop(f"{failed}{_without('second' if away else 'local')}") from None


def newest(place, install_first=True):
    """What a place holds: {"copies": n, "last": time of the last whole copy, "size": its size}, or None."""
    try:
        said = _keeper("pgbackrest", "--stanza=questify", f"--repo={NUMBERS[place]}", "--output=json", "--log-level-console=off",
                       "info", what=f"Asking the copies {IN_WORDS[place]}", timeout=180)
    except docker.Failed as failed:
        raise Stop(f"The place for the copies {IN_WORDS[place]} does not answer:\n{failed}{_without(place, install_first)}") from None
    stanza = (json.loads(said[said.index("["):]) or [{}])[0]
    broken = [repo["status"] for repo in stanza.get("repo", []) if repo["status"]["code"] not in (0, 1, 2)]
    if broken:
        raise Stop(f"The place for the copies {IN_WORDS[place]} does not work: {broken[0]['message'][:400]}"
                   f"{_without(place, install_first)}")
    made = stanza.get("backup") or []
    if not made:
        return None
    size = made[-1]["info"]["size"]
    return {"copies": len(made), "last": made[-1]["timestamp"]["stop"], "size": size}


def refuse_a_used_place(settings):
    """A new, empty Questify must never write over the copies of another one: that would be the end of the older data."""
    for place in places(settings):
        found = newest(place)
        if found:
            last = base.clock(datetime.datetime.fromtimestamp(found["last"], datetime.timezone.utc))
            raise Stop(f"The place for the copies {IN_WORDS[place]} already holds a Questify database (newest copy: {last}).\n"
                       f"  To bring that one back:   questify restore latest --from {place}\n"
                       "  To start an empty one:    use another bucket, or move the old copies away, then install again.")


def open_places(settings):
    """Gets the places ready for this database and proves that a change written now arrives in each."""
    docker.up("keeper", wait=300)
    _wait_for_turn()
    _in_every_place("keeper", "open", what="Opening the places for the copies and sending a first change there", timeout=PATIENCE + 600)


def copy_now(kind="full"):
    """A copy to every place, now; waits for it. `kind`: full, incr (on top of the last whole one), or needed (a whole one, where the
    keeper has not made one already)."""
    _wait_for_turn()
    _in_every_place("keeper", "backup", kind, timeout=PATIENCE + 6 * 3600, what="Copying the database")


def _wait_for_turn():
    """Says so when the keeper is at a long job of its own; the word that comes next waits for that."""
    try:
        doing = docker.inside("keeper", "keeper", "busy", timeout=base.ANSWER_WITHIN).strip()
    except docker.Failed:
        # An upgrade still talks to the keeper of the version before, which may not know this word.
        return
    if doing:
        base.say(f"          Waiting for {doing} to finish first (two hours at most)")


def send(seconds=120):
    """Sends the newest changes to every place and returns the moment up to which every place holds everything."""
    said = _in_every_place("keeper", "send", str(seconds), timeout=seconds + 120, what="Sending the newest changes")
    return datetime.datetime.fromtimestamp(int(said.split()[-1]), datetime.timezone.utc)


def send_if_possible():
    """On the way back to an older moment, a place that does not answer must not stand in the way."""
    try:
        send()
    except Stop as trouble:
        base.say(f"WARNING: {trouble}\n  Going on with what the copies hold.")


def numbers():
    """The keeper's own page of numbers as {name{labels}: value}; empty when it does not answer."""
    try:
        page = docker.inside("keeper", "cat", "/run/keeper/metrics", timeout=base.ANSWER_WITHIN)
    except Stop:
        return {}
    return {name: float(value) for name, value in re.findall(r"^(\S+) ([0-9.]+)$", page, re.M)}


def kept(name):
    """One of the two lists beside the copies on this machine (counts.jsonl, erased.txt); empty when it is not there."""
    return base.read(f"{base.BACKUPS}/kept/{name}", "")
