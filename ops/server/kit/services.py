"""What the two pairs stand on: the database, Redis, the keeper of the copies, the dashboard and the door."""
from kit import base, copies, database, docker, files, machine
from kit.base import KIT, PROJECT, STATE, Stop

DOOR = f"{STATE}/edge/live.caddy"


def edge_image(kit=KIT):
    """The door's image as compose.yaml pins it."""
    for line in base.read(f"{kit}/compose.yaml").splitlines():
        word = line.strip().removeprefix("image: ")
        if word.startswith("caddy:"):
            return word
    raise Stop("compose.yaml names no image for the door.")


def hash_password(password):
    """The form the dashboard's door keeps of its password. The password goes in through standard input."""
    # The program carries the right to open low ports, and does not start where that right is taken away.
    done = docker.once(edge_image(), "caddy", "hash-password", "--algorithm", "bcrypt", "--bcrypt-cost", "10",
                       stdin=f"{password}\n{password}\n", rights=["NET_BIND_SERVICE"], what="Making the dashboard's password")
    return done.strip().splitlines()[-1]


def first_state(state):
    """Decides once what may never change by itself later."""
    state.setdefault("volume", f"{PROJECT}_database-1")
    state.setdefault("ipv6", machine.has_ipv6())


def look_for_ipv6(state):
    """The machine may have got an IPv6 address since the installation, or lost it. `open_door` then makes the door's network anew."""
    state["ipv6"] = machine.has_ipv6()
    base.save_state(state)


def write_down(settings, state):
    """All files the containers read, and the settings of the compose project."""
    files.write_all(settings, state)
    files.make_certificate(state["database_image"])
    files.write_compose_env(settings, state)


def make_database(settings, state):
    """The empty database of a new installation; a volume that holds one already is left as it is."""
    database.make_volume(state["volume"])
    if database.holds_a_database():
        return False
    base.step("Asking the places for the copies whether they are empty")
    copies.refuse_a_used_place(settings)
    base.step("Making the empty database")
    database.make()
    return True


def raise_all(settings, state):
    """Starts what is not running and renews what changed; Docker leaves the rest alone. The dashboard comes last, when
    everything runs (install.finish): it would report a half-started machine."""
    if not docker.volume_exists(state["volume"]):
        raise Stop("The database of this machine is gone: its volume is not there any more. The copies still have it:\n"
                   "  questify restore latest   (docs/SERVER.md, \"When something breaks\")")
    write_down(settings, state)
    base.step("Starting what the game stands on")
    docker.up("database", wait=900)
    docker.wait_for(database.answers, 900, "The database is still replaying changes after 15 minutes: see `docker logs`.")
    database.prepare(settings, state["tool"])
    docker.up("redis")
    # The first time the keeper waits for the tables and its places (copies.open_places).
    if docker.container("keeper"):
        docker.up("keeper", wait=300)
    if "monitoring" not in settings.on and docker.container("monitoring"):
        docker.remove("monitoring")
    open_door(state)


def open_door(state):
    """Starts the door, or lets the running one read its settings again; the requests in hand are finished first."""
    live = state.get("live")
    base.write(DOOR, files.live_file(live), 0o644)
    carries = docker.run(["docker", "network", "ls", "--filter", f"name=^{PROJECT}_public$", "--format", "{{.IPv6}}"]).strip()
    if carries and carries != str(state["ipv6"]).lower():
        base.step(f"This machine has {'an' if state['ipv6'] else 'no'} IPv6 address now: the door starts again, which takes some seconds")
        docker.remove("edge")
        docker.run(["docker", "network", "rm", f"{PROJECT}_public"], what="Making the door's network anew")
    before = docker.container("edge")
    docker.up("edge", wait=120)
    after = docker.container("edge")
    if before and before["Id"] == after["Id"]:
        reload_door()


def reload_door():
    docker.inside("edge", "caddy", "reload", "--force", "--config", "/etc/caddy/Caddyfile", "--address", "127.0.0.1:2019",
                  timeout=120, what="Giving the door its new settings")


def lead_to(pair):
    """Sends every new visitor to this pair (or closes the door with None)."""
    before = base.read(DOOR, "")
    base.write(DOOR, files.live_file(pair), 0o644)
    try:
        reload_door()
    except Stop:
        if before:
            base.write(DOOR, before, 0o644)
        raise


def live_pair():
    """The pair the door leads to, whatever the notes say: "a", "b" or None."""
    text = base.read(DOOR, "")
    return next((pair for pair in docker.PAIR_PROFILES if f"api-{pair}:3000" in text), None)
