"""The two pairs, a and b, each one API and one web app. One is live. Whatever changes (a version, a setting), the other pair is
started with it, proven, and only then sent the visitors; it is watched for a while, and the old pair takes over again by
itself when something is wrong."""
import os
import re
import time

from kit import base, catalogue, docker, door, files, services
from kit.base import Stop

WATCH = int(os.environ.get("QUESTIFY_WATCH_SECONDS", "100"))
# How long the old pair may take to finish the requests it has in hand (a big import may need five minutes).
IN_HAND = int(os.environ.get("QUESTIFY_IN_HAND_SECONDS", "300"))


class WentBack(Stop):
    """The new pair was not good enough; the old one is live."""


def other(pair):
    return "b" if pair == "a" else "a"


def containers(pair):
    return [f"api-{pair}", f"web-{pair}"]


def _fetch(pair, part, path, host=None):
    """Asks a pair directly, from inside the door's container, before any visitor is sent there."""
    header = ["--header", f"Host: {host}"] if host else []
    return docker.inside("edge", "wget", "-q", "-T", "10", *header, "-O", "-", f"http://{part}-{pair}:3000{path}", timeout=60)


def prove(settings, pair, commit):
    """The gate. Everything here must work before the first visitor arrives."""
    port = catalogue.port_of(settings)
    web, console = f"{settings.get('WEB_HOST')}{port}", f"{settings.get('CONSOLE_HOST')}{port}"
    questions = (
        ("the API reaches its database", "api", "/readyz", None, '"status"'),
        ("the API is the right version", "api", "/healthz", None, commit),
        ("the API reads its tables", "api", "/v1/cities", None, "{"),
        ("the sign-in page opens", "web", "/en/sign-in", web, "<html"),
        ("the console's sign-in page opens", "web", "/en/sign-in", console, "<html"),
        ("the website reaches the API", "web", "/v1/config", web, "{"),
    )
    for what, part, path, host, expected in questions:
        try:
            answer = _fetch(pair, part, path, host)
        except docker.Failed as failed:
            raise Stop(f"The new pair is not fit: \"{what}\" failed.\n{failed}\n{docker.tail(f'{part}-{pair}')}") from None
        if expected not in answer:
            raise Stop(f"The new pair is not fit: \"{what}\" got an answer that does not say {expected[:12]}.")


def _restarts(pair):
    facts = [docker.container(name) for name in containers(pair)]
    return [f"{name} ended by itself" for name, one in zip(containers(pair), facts, strict=True)
            if not one or one["RestartCount"] > 0 or one["State"]["Status"] != "running"]


def watch(settings, pair, seconds, already=()):
    """Looks at the live site the way visitors do. Returns the sentence that says what is wrong, or None. What did not work
    before the switch either (`already`: a name without a certificate, say) is not the new pair's fault."""
    log, end, in_a_row, own, own_bad = door.AccessLog(settings), time.monotonic() + seconds, {}, 0, 0
    while True:
        failed = {what: sentence for what, sentence in door.visit(settings) if what not in already}
        own += len(door.VISITS)
        own_bad += sum("answered 5" in sentence for sentence in failed.values())
        in_a_row = {what: in_a_row.get(what, 0) + 1 for what in failed}
        for what, times in in_a_row.items():
            if times >= 3:
                return f"{what} {failed[what]}, three times in a row"
        ended = _restarts(pair)
        if ended:
            return ended[0]
        total, bad = log.look()
        total, bad = total - own, bad - own_bad
        if total >= 20 and bad > total / 10:
            return f"{bad} of {total} answers to visitors were failures"
        if time.monotonic() > end:
            return None
        time.sleep(2)


def _as_in_table(address):
    """An IPv4 address the way Linux writes it in /proc/net/tcp: 10.0.2.3 is 0302000A."""
    return "".join(f"{int(part):02X}" for part in reversed(address.split(".")))


def _in_hand(pair):
    """How many visitors' connections the pair still answers on; idle ones are gone when the door has turned away. Its own
    health check does not count, nor what its website keeps open to its API: whoever waits for that waits at the website."""
    website = docker.container(f"web-{pair}")
    networks = website["NetworkSettings"]["Networks"].values() if website else ()
    own = tuple(_as_in_table(one) for one in ["127.0.0.1", *(net["IPAddress"] for net in networks if net["IPAddress"])])
    count = 0
    for name in containers(pair):
        try:
            table = docker.inside(name, "cat", "/proc/net/tcp", "/proc/net/tcp6", timeout=base.ANSWER_WITHIN)
        except Stop:
            continue
        # Local address:port, remote address:port, state 01 (open); 0BB8 is port 3000.
        count += sum(not remote.endswith(own) for remote in re.findall(r"^\s*\d+: \S+:0BB8 (\S+):\S+ 01 ", table, re.M))
    return count


def _let_finish(pair, seconds):
    end, told = time.monotonic() + seconds, False
    while _in_hand(pair) and time.monotonic() < end:
        if not told:
            base.step("Waiting for the old pair to finish the requests it has in hand")
            told = True
        time.sleep(3)


def _go_back(settings, state, pair, why):
    """Leads the visitors to the old pair again and takes the new one away."""
    old = state.get("live")
    tails = "\n".join(filter(None, (docker.tail(name) for name in containers(pair))))
    if old and services.live_pair() != old:
        base.step(f"Going back to pair {old}: {why}")
        services.lead_to(old)
    elif not old:
        services.lead_to(None)
    docker.remove(*containers(pair))
    state["pairs"].pop(pair, None)
    files.write_compose_env(settings, state)
    base.save_state(state)
    still = door.wait_until_it_answers(settings, 30) if old else []
    if still:
        raise Stop(f"{why}\n{tails}\n  The old pair is live again, but {still[0][0]} {still[0][1]}: look at `questify status` now.")
    raise WentBack(f"{why}\n{tails}\n  " + ("The site runs as it did before this command." if old else "Nothing is live yet."))


def replace(settings, state, version, watch_seconds=WATCH):
    """Makes this version (or these new settings) live. On any trouble the old pair is live again and this raises WentBack."""
    old = state.get("live")
    new = other(old) if old else "a"
    state.setdefault("pairs", {})[new] = {part: version[part] for part in ("version", "commit", "api", "web")}
    files.write_compose_env(settings, state)
    base.save_state(state)
    already = [what for what, _ in door.visit(settings)] if old else []
    base.step(f"Starting pair {new} with {version['version']}")
    docker.remove(*containers(new))
    try:
        docker.up(*containers(new), wait=300)
        base.step("Proving it before anybody is sent there")
        prove(settings, new, version["commit"])
        base.step(f"Sending the visitors to pair {new}" + (f"; watching for {watch_seconds} seconds" if old else ""))
        services.lead_to(new)
        wrong = watch(settings, new, watch_seconds, already) if old else None
    except (Stop, KeyboardInterrupt) as trouble:
        _go_back(settings, state, new, str(trouble) or "Stopped at the keyboard.")
    if wrong:
        _go_back(settings, state, new, f"The new pair is not good enough: {wrong}.")
    state["live"], state["fingerprint"] = new, fingerprint(state["pairs"][new])
    base.save_state(state)
    if old:
        _let_finish(old, IN_HAND)
        base.step(f"Stopping pair {old}")
        docker.remove(*containers(old))
        state["pairs"].pop(old, None)
        files.write_compose_env(settings, state)
        base.save_state(state)


def fingerprint(pair):
    """What the live pair was started with. When it would be another one now, the pair has to be replaced."""
    limits = re.findall(r"^QUESTIFY_(?:API|WEB)_MEMORY=.*$", base.read(docker.COMPOSE_ENV), re.M)
    return " ".join([files.apps_fingerprint(), pair["api"], pair["web"], *limits])


def is_up_to_date(state):
    live = state.get("live")
    if not live or live not in state.get("pairs", {}):
        return False
    return state.get("fingerprint") == fingerprint(state["pairs"][live]) and all(map(docker.is_healthy, containers(live)))
