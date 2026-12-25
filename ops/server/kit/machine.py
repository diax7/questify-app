"""The machine: is it fit to carry Questify, and how is its memory shared out."""
import ctypes
import json
import os
import re
import shutil
import socket
import subprocess

from kit import base
from kit.base import PROJECT, STATE, Stop

MB = 1024 * 1024
GB = 1024 * MB
# Addresses that only mean something inside a network.
PRIVATE = re.compile(r"10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|127\.|f[cd]|fe80")


def total_memory():
    """In MB. QUESTIFY_MEMORY_MB makes the kit believe in a smaller machine."""
    told = os.environ.get("QUESTIFY_MEMORY_MB")
    if told:
        return int(told)
    return int(re.search(r"MemTotal:\s+(\d+)", base.read("/proc/meminfo"))[1]) // 1024


def _share(total, part, low, high):
    return int(min(max(total * part, low), high))


def disk(path=STATE):
    """The size and the free room, in bytes, of the disk that holds this folder (or will hold it)."""
    while not os.path.exists(path):
        path = os.path.dirname(path) or "/"
    facts = os.statvfs(path)
    return facts.f_frsize * facts.f_blocks, facts.f_frsize * facts.f_bavail


def plan(pool, total=None, disk_size=None):
    """How much each part may use, in MB. The limits add up to more than the machine has on purpose: they stop one part from
    starving the others and are never all reached; what the database takes for itself (shared_buffers) is a fifth."""
    total = total or total_memory()
    size = (disk_size or disk()[0]) // MB
    database = _share(total, 0.55, 512, 1024 * 1024)
    connections = 2 * (pool + 3 + 4) + 20
    changes = _share(size, 0.05, 512, 8192)
    return {
        "api": _share(total, 0.15, 512, 3072),
        "web": _share(total, 0.10, 384, 1536),
        "redis": _share(total, 0.03, 64, 512),
        "redis_data": int(_share(total, 0.03, 64, 512) * 0.7),
        "keeper": _share(total, 0.06, 384, 1536),
        "monitoring": _share(total, 0.12, 768, 1536),
        "database": database,
        "database_shared": max(128, database // 4),
        "shared_buffers": max(128, int(database * 0.36)),
        "effective_cache_size": int(database * 0.75),
        "maintenance_work_mem": _share(database, 1 / 16, 64, 1024),
        "work_mem": _share(database, 0.25 / connections, 4, 32),
        "max_connections": connections,
        "max_wal_size": changes,
        "min_wal_size": max(128, changes // 8),
        # Smaller only where the kit is proven (ops/server/proof).
        "waiting_changes": int(os.environ.get("QUESTIFY_QUEUE_MB") or _share(size, 0.15, 1024, 20 * 1024)),
        "builder": _share(total, 0.6, 3072, 8192),
    }


def _answer(*command):
    """What a program says, or None when it is not there or refuses. One that takes too long is neither: nothing follows from it."""
    try:
        done = subprocess.run(command, capture_output=True, text=True, timeout=base.ANSWER_WITHIN, check=False)
    except FileNotFoundError:
        return None
    except subprocess.TimeoutExpired:
        raise Stop(f"\"{' '.join(command[:3])}\" gave no answer for {base.ANSWER_WITHIN // 60} minutes: this machine has too much to "
                   "do, or Docker hangs. Try again a little later; if that does not help: sudo systemctl restart docker (the site is "
                   "away for about a minute).") from None
    return done.stdout.strip() if done.returncode == 0 else None


def _version(text):
    found = re.search(r"(\d+)\.(\d+)", text or "")
    return (int(found[1]), int(found[2])) if found else None


def addresses():
    """This machine's own public addresses, by family. A machine behind its provider's translation shows none."""
    try:
        links = json.loads(_answer("ip", "-j", "address", "show", "scope", "global") or "[]")
    except ValueError:
        links = []
    found = {4: set(), 6: set()}
    for link in links:
        if re.match(r"(docker|br-|veth|virbr)", link.get("ifname", "")):
            continue
        for address in (one.get("local", "") for one in link.get("addr_info", [])):
            if address and not PRIVATE.match(address):
                found[6 if ":" in address else 4].add(address)
    return found


def has_ipv6():
    return bool(addresses()[6])


def leads_to(host):
    """The addresses a name leads to now."""
    try:
        return {item[4][0] for item in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    except socket.gaierror:
        return set()


def clock_is_set():
    """Whether the system keeps its clock right by itself (None when it cannot be asked). Codes and certificates need it."""
    try:
        # adjtimex(2) with nothing to change: 5 means "not synchronized".
        answer = ctypes.CDLL(None).adjtimex(ctypes.create_string_buffer(512))
    except (OSError, AttributeError):
        return None
    return None if answer < 0 else answer != 5


def port_is_free(port):
    """Whether nobody listens on it."""
    for family, address in ((socket.AF_INET, "0.0.0.0"), (socket.AF_INET6, "::")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as probe:
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                probe.bind((address, port))
        except PermissionError:
            continue
        except OSError as error:
            if family == socket.AF_INET6 and error.errno in (97, 99):
                continue
            return False
    return True


def room_needed(installed, building):
    """How many GB must be free for a version: the first one or one more, built here or pulled. The images of one take 4 GB, and building
    fills a cache of up to 12 (versions.py). (QUESTIFY_ROOM_GB: the proof plays on a machine that others fill too.)"""
    usual = (15 if building else 5) if installed else (30 if building else 15)
    return int(os.environ.get("QUESTIFY_ROOM_GB", usual))


def check(settings, needed, building):
    """Facts about the machine as (verdict, sentence): "ok", "warn" or "stop"."""
    yield from _system()
    yield from _programs(building)
    yield from _room(needed, building)
    yield from _ports(settings)
    yield from _names(settings)


def _system():
    release = dict(line.partition("=")[::2] for line in base.read("/etc/os-release", "").splitlines())
    name = release.get("PRETTY_NAME", "an unknown system").strip('"')
    good = release.get("ID") == "ubuntu" and release.get("VERSION_ID", "").strip('"') == "24.04"
    yield ("ok", name) if good else ("warn", f"{name}: the kit is proven on Ubuntu 24.04 only")
    if os.geteuid() != 0:
        yield "stop", "This command needs root: put sudo in front of it"
    synchronized = clock_is_set()
    if synchronized is False:
        yield "warn", "The clock is not kept right by itself (timedatectl set-ntp true): sign-in codes and certificates depend on it"


def _programs(building):
    docker = _version(_answer("docker", "version", "--format", "{{.Server.Version}}"))
    compose = _version(_answer("docker", "compose", "version", "--short"))
    if not docker:
        yield "stop", ("Docker does not answer: sudo systemctl restart docker" if shutil.which("docker") else
                       "Docker is missing: sudo apt-get install -y docker.io docker-compose-v2 docker-buildx")
        return
    if docker < (27, 0):
        yield "stop", f"Docker {docker[0]}.{docker[1]} is too old: 27 or newer is needed"
    if not compose or compose < (2, 30):
        yield "stop", "Docker Compose 2.30 or newer is needed: sudo apt-get install -y docker-compose-v2"
    if building and not _answer("docker", "buildx", "version"):
        yield "stop", "Docker cannot build images: sudo apt-get install -y docker-buildx"
    if building and not shutil.which("git"):
        yield "stop", "git is missing: sudo apt-get install -y git"
    if docker and compose:
        yield "ok", f"Docker {docker[0]}.{docker[1]} with Compose {compose[0]}.{compose[1]}"


def _room(needed, building):
    memory, (size, free) = total_memory(), disk()
    # What the system keeps for itself makes a machine sold as 8 GB show a little less.
    least = 7500 if building else 3700
    verdict = "ok" if memory >= least else "warn"
    note = "" if memory >= least else f": less than {'8 GB, too little to build on this machine' if building else '4 GB'}"
    yield verdict, f"{memory / 1024:.1f} GB of memory, {os.cpu_count()} processors{note}"
    if free < needed * GB:
        yield "stop", f"Only {free / GB:.0f} GB free on the disk of {STATE}; installing a version needs {needed} GB"
    else:
        yield ("ok" if free > size * 0.2 else "warn"), f"{free / GB:.0f} GB of {size / GB:.0f} GB free on the disk"


def _ports(settings):
    # Our own door may hold them already: after an installation, or after one that stopped half-way.
    if _answer("docker", "ps", "--quiet", "--filter", f"label=com.docker.compose.project={PROJECT}",
               "--filter", "label=com.docker.compose.service=edge"):
        return
    for name in ("HTTP_PORT", "HTTPS_PORT"):
        port = settings.get(name)
        if port.isdigit() and not port_is_free(int(port)):
            yield "stop", f"Port {port} is already taken by another program on this machine (ss -ltnp shows which)"


def _names(settings):
    """Whether the public names lead here. Only the settings' names are shown, never what is in them."""
    own = addresses()
    for name in ("WEB_HOST", "CONSOLE_HOST", "API_HOST", "MONITORING_HOST"):
        host = settings.get(name)
        if not host:
            continue
        found = leads_to(host)
        elsewhere = {a for a in found if own[6 if ":" in a else 4] and a not in own[6 if ":" in a else 4]}
        if not found:
            yield "warn", f"The name in {name} leads nowhere yet: add it to your DNS, or no certificate can be made"
        elif elsewhere:
            yield "warn", f"The name in {name} leads to another machine than this one: look at your DNS"
        elif any(":" in address for address in found) and not own[6]:
            yield "warn", f"The name in {name} has an IPv6 address (AAAA), but this machine has none: take it out of your DNS"
        else:
            yield "ok", f"The name in {name} leads here"
