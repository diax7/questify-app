"""Talking to Docker: the compose project, one-off containers, images."""
import json
import os
import subprocess
import time

from kit import base
from kit.base import ETC, KIT, PROJECT, STATE, Stop

COMPOSE_ENV = f"{STATE}/compose.env"
# For what the kit does not know: a private certificate authority, an extra network. Optional; read after the kit's own file.
OVERRIDE = f"{ETC}/compose.override.yaml"
PAIR_PROFILES = ("a", "b")


class Failed(Stop):
    """A command that did not work; `output` is what it said."""

    def __init__(self, sentence, output, code):
        super().__init__(sentence)
        self.output = output
        self.code = code


def run(command, stdin=None, timeout=600, env=None, what=None, allow=(0,), private=False):
    """Runs a command and returns what it printed. Secrets and addresses of people are never on the command line (every user of a
    machine can read those); they go in through `stdin` or a file. What a `private` command says names people too: it is for the
    screen, never for the log."""
    base.log("$ " + " ".join(command))
    try:
        done = subprocess.run(command, input=stdin, capture_output=True, text=True, timeout=timeout, check=False,
                              env={**os.environ, **(env or {})}, stdin=None if stdin is not None else subprocess.DEVNULL)
    except FileNotFoundError:
        raise Stop(f"{command[0]} is not on this machine: see `questify check`.") from None
    except subprocess.TimeoutExpired:
        raise Failed(f"{what or command[0]} did not finish within {timeout // 60 or 1} minutes.", "", -1) from None
    if done.returncode not in allow:
        output = (done.stdout + done.stderr).strip()
        if private:
            raise Failed(f"{what} did not work.", output, done.returncode)
        base.log(output[-4000:])
        last = "\n".join(f"    {line[:300]}" for line in output.splitlines()[-6:])
        raise Failed(f"{what or ' '.join(command[:3])} failed:\n{last}\n  The whole output is in {base.LOGS}/questify.log.",
                     output, done.returncode)
    return done.stdout


def compose(*arguments, kit=KIT, profiles=(), **options):
    """`docker compose` on the project, with every container's settings filled in from compose.env."""
    command = ["docker", "compose", "--project-name", PROJECT, "--env-file", COMPOSE_ENV, "--file", f"{kit}/compose.yaml"]
    if os.path.exists(OVERRIDE):
        command += ["--file", OVERRIDE]
    for profile in profiles:
        command += ["--profile", profile]
    return run([*command, *arguments], **options)


def up(*services, kit=KIT, wait=600, what=None):
    """Starts containers, or renews those whose settings or image changed, and waits until they answer."""
    profiles = {"api-a": "a", "web-a": "a", "api-b": "b", "web-b": "b", "monitoring": "monitoring", "restored": "restore"}
    try:
        compose("up", "--detach", "--no-deps", "--wait", "--wait-timeout", str(wait), *services, kit=kit,
                profiles=sorted({profiles[s] for s in services if s in profiles}), timeout=wait + 60,
                what=what or f"Starting {' and '.join(services)}")
    except Failed as failed:
        tails = "\n".join(filter(None, (tail(service) for service in services)))
        raise Failed(f"{failed}\n{tails}" if tails else str(failed), failed.output, failed.code) from None


def container(service):
    """The container of a service: its facts, or None when there is none."""
    ids = run(["docker", "ps", "--all", "--quiet", "--filter", f"label=com.docker.compose.project={PROJECT}",
               "--filter", f"label=com.docker.compose.service={service}",
               "--filter", "label=com.docker.compose.oneoff=False"]).split()
    return json.loads(run(["docker", "inspect", ids[0]]))[0] if ids else None


def is_running(service):
    facts = container(service)
    return bool(facts) and facts["State"]["Status"] == "running"


def is_healthy(service):
    facts = container(service)
    return bool(facts) and facts["State"].get("Health", {}).get("Status") == "healthy"


def last_lines(service, lines):
    """The last lines a container wrote."""
    facts = container(service)
    if not facts:
        return []
    done = subprocess.run(["docker", "logs", "--tail", str(lines), facts["Id"]], capture_output=True, text=True, check=False)
    return (done.stdout + done.stderr).strip().splitlines()


def tail(service, lines=8):
    """The last words of a container, for a person who has to see why it is not well. A healthy one has nothing to explain."""
    said = [] if is_healthy(service) else last_lines(service, lines)
    return f"  Last words of {service}:\n" + "\n".join(f"    {line[:300]}" for line in said) if said else ""


def remove(*services):
    """Stops containers the orderly way and takes them away. Volumes stay."""
    compose("rm", "--stop", "--force", *services, profiles=("a", "b", "monitoring", "restore", "tool"), timeout=400,
            what=f"Stopping {' and '.join(services)}")


def inside(service, *command, stdin=None, timeout=600, what=None, user=None):
    """Runs a command in a running container."""
    who = ["--user", user] if user else []
    return compose("exec", "--no-TTY", *who, service, *command, stdin=stdin, timeout=timeout, what=what,
                   profiles=("a", "b", "monitoring", "restore"))


def one_off(service, *command, stdin=None, timeout=3600, what=None, environment=None, private=False, overrule=None):
    """A container of its own for one command, with the volumes, networks and settings of a service. `environment` is passed on
    by name, so that no value is on the command line. `overrule` changes what compose.env says, for this one container."""
    extra = [part for name in (environment or {}) for part in ("--env", name)]
    return compose("run", "--rm", "--no-deps", "--no-TTY", "--quiet-pull", *extra, service, *command, stdin=stdin, timeout=timeout,
                   what=what, profiles=("a", "b", "tool", "restore", "monitoring"), env={**(environment or {}), **(overrule or {})},
                   private=private)


def tool(*command, image=None, **options):
    """A one-off job with the API's image and the owner's sign-in: migrations, accounts, erasing again. The image is the live version's,
    unless the job is for the tables of another one."""
    return one_off("tool", *command, overrule={"QUESTIFY_TOOL": image} if image else None, **options)


def once(image, *command, stdin=None, what=None, rights=()):
    """A throw-away container without network or rights, to look into an image or use a program in it."""
    start = ["docker", "run", "--rm", "--interactive", "--network", "none", "--read-only", "--cap-drop", "ALL",
             "--security-opt", "no-new-privileges", "--tmpfs", "/tmp"]
    for right in rights:
        start += ["--cap-add", right]
    return run([*start, image, *command], stdin=stdin, what=what)


def image_id(reference):
    """The exact image a name stands for now, or None when it is not on this machine."""
    try:
        return run(["docker", "image", "inspect", "--format", "{{.Id}}", reference]).strip()
    except Failed:
        return None


def volume_exists(name):
    return name in run(["docker", "volume", "ls", "--quiet", "--filter", f"name={name}"]).split()


def wait_for(question, seconds, sentence, pause=1.0):
    """Asks until the answer is true; stops with the sentence when the time is over."""
    end = time.monotonic() + seconds
    while True:
        answer = question()
        if answer:
            return answer
        if time.monotonic() > end:
            raise Stop(sentence)
        time.sleep(pause)
