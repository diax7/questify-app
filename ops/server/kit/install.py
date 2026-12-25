"""install, upgrade and rollback: each safe to repeat, each going back by itself when the new version is not good enough."""
import copy
import json
import os
import subprocess

from kit import base, catalogue, copies, database, docker, door, machine, pairs, services, versions
from kit.base import LOGS, RELEASES, ROOT, STATE, Stop


def note(state, what, version):
    """The last thirty things that happened here, for `questify status`."""
    state["history"] = [*state.get("history", []), {"at": f"{base.now():%Y-%m-%dT%H:%M:%SZ}", "what": what, "version": version}][-30:]
    base.save_state(state)


def live_facts(state):
    """The version that is live: {"version", "commit", "api", "web"}, the last two its images. Empty when none is."""
    return state.get("pairs", {}).get(state.get("live")) or {}


def checked_settings(installed, builds=True):
    """The settings, or a stop with everything that is wrong with them or with this machine. What brings no version (new settings, the way
    back) asks for no free room: on a full disk it may be what makes some."""
    brought = catalogue.write_settings_file()
    settings = catalogue.load()
    wrong = [f"{name} {sentence}".strip() for name, sentence in settings.problems]
    building = settings.get("IMAGES") == "build"
    needed = machine.room_needed(installed, building) if builds else 0
    wrong += [sentence for verdict, sentence in machine.check(settings, needed, building) if verdict == "stop"]
    if wrong:
        new = "\n  This version brought new settings: they are at the end of the file." if brought == "added" else ""
        raise Stop(f"Not yet. In {catalogue.SETTINGS}, or on this machine:\n" + "\n".join(f"  - {one}" for one in wrong) + new +
                   "\n  Nothing was changed. `questify check` shows everything.")
    return settings


def catch_up(state):
    """An earlier command may have been cut off in the middle (a power cut): the door knows which pair is live."""
    really = services.live_pair()
    if really and really != state.get("live") and really in state.get("pairs", {}):
        base.say(f"The last command was cut off while it was switching. Pair {really} is live; going on from there.")
        state["live"], state["fingerprint"] = really, "cut off"
        base.save_state(state)
    spare = pairs.other(state["live"]) if state.get("live") else None
    if spare and any(map(docker.container, pairs.containers(spare))):
        docker.remove(*pairs.containers(spare))


def take_over(state, version, words, lock):
    """Goes on with the kit of the wanted version, unless this is it."""
    here = versions.this_release()
    if here and here["version"] == version:
        return here
    folder = versions.source(state)
    commit = versions.commit_of(folder, version)
    target = versions.take_out(folder, version, commit)
    state["source"] = folder
    base.save_state(state)
    return versions.hand_over(target, words, lock)


def install(version, lock):
    """The first time: everything, from an empty machine. Later: brings what runs in line with the settings."""
    state = base.load_state()
    if state.get("live"):
        return _again(state, version, lock)
    if not versions.this_release():
        version = versions.pick(versions.source(state), version)
        checked_settings(installed=False)
        take_over(state, version, ["install", version], lock)
    release = versions.this_release()
    if version and version != release["version"]:
        take_over(state, version, ["install", version], lock)
    base.say(f"Installing Questify {release['version']}. This takes 15 to 40 minutes, most of it building.")
    settings = make_ready(state, release)
    services.make_database(settings, state)
    services.raise_all(settings, state)
    base.step("Making the tables")
    database.migrate(settings, state["ready"])
    base.step("Opening the places for the copies and making the first copy")
    copies.open_places(settings)
    if any(not copies.newest(place) for place in copies.places(settings)):
        copies.copy_now()
    pairs.replace(settings, state, state["ready"])
    del state["ready"]
    note(state, "installed", release["version"])
    finish(settings, state)
    base.say(NEXT.format(web=settings.get("WEB_HOST")))


NEXT = """
Questify is installed. Now, in this order (docs/SERVER.md has the details):
  1. questify first-admin <your email>      makes the first platform owner; run it again after the first sign-in
  2. questify test-alert                    a test message must reach your mailbox and your phone
  3. questify recovery-kit <file>           everything needed to bring Questify back on another machine; keep it elsewhere
  4. the outside watcher, for the day this whole machine is down
"""


def make_ready(state, release):
    """Settings, secrets and images: what `install` needs, and `restore` on a new machine. The version waits in the state as "ready"."""
    checked_settings(installed=False)
    services.first_state(state)
    settings = make_secrets(state, new_machine=not docker.volume_exists(state["volume"]))
    images = versions.images(settings, release, state)
    state.update(**_images_of(images), kit=release["version"], ready=_version(release, images))
    base.save_state(state)
    services.write_down(settings, state)
    return settings


def _version(release, images):
    """A version as the notes hold it (see live_facts)."""
    return {"version": release["version"], "commit": release["commit"], "api": images["api"], "web": images["web"]}


def _images_of(images):
    """The images that are not one of a pair: the one-off jobs', the database's, the dashboard's."""
    return {"tool": images["api"], "database_image": images["database"], "monitoring_image": images.get("monitoring", "none")}


def make_secrets(state, new_machine=False):
    """Makes the secrets this version needs and this machine has never had. Returns the settings with them."""
    brought = new_machine and os.path.exists(catalogue.SECRETS)
    state["secrets"], fresh = catalogue.make_secrets(services.hash_password, [] if new_machine else state.get("secrets"))
    base.save_state(state)
    if fresh and state.get("live"):
        base.say(f"          {', '.join(fresh)} is new. Make a new recovery kit when this is done: questify recovery-kit <file>")
    elif fresh and brought:
        base.say(f"WARNING: {catalogue.SECRETS} had no {', '.join(fresh)}, so it was made new. That is right when this version is\n"
                 "  newer than your recovery kit. If not, what was locked with the old one stays closed: stop, and open your newest kit.")
    return catalogue.load()


def _again(state, version, lock):
    """`install` on a machine that runs Questify: new settings, or a container that somebody removed."""
    now = live_facts(state)
    here = versions.this_release()
    wanted = version or (here["version"] if here else versions.pick(versions.source(state), None))
    if wanted not in (now.get("version"), state.get("kit")):
        raise Stop(f"Questify {now.get('version')} runs here. To go to {wanted}: questify upgrade {wanted}")
    if not here:
        # Started from the git checkout, which may have changed since: the release's own kit goes on.
        take_over(state, state["kit"], ["install"], lock)
    checked_settings(installed=True, builds=False)
    settings = make_secrets(state)
    catch_up(state)
    images_back(settings, state)
    services.look_for_ipv6(state)
    services.raise_all(settings, state)
    database.migrate(settings, live_facts(state))
    copies.open_places(settings)
    if any(not copies.newest(place) for place in copies.places(settings)):
        base.step("Making the first copy in a new place")
        copies.copy_now("needed")
    now = live_facts(state)
    if pairs.is_up_to_date(state):
        base.say("The API and the website already run with these settings.")
    else:
        pairs.replace(settings, state, now)
        note(state, "settings renewed", now["version"])
    finish(settings, state)
    base.say(f"Questify {now['version']} runs as {catalogue.SETTINGS} says.")


def images_back(settings, state):
    """Makes the live version's images again when somebody cleaned them away."""
    now = live_facts(state)
    wanted = [now["api"], now["web"], state["database_image"], state["monitoring_image"]]
    if all(name == "none" or docker.image_id(name) for name in wanted) and \
            not ("monitoring" in settings.on and state["monitoring_image"] == "none"):
        return
    checked_settings(installed=True)
    base.step("Some images of the live version are missing; making them again")
    release = json.loads(base.read(f"{RELEASES}/{now['version']}/release.json"))
    images = versions.images(settings, release, state)
    now.update(_version(release, images))
    state.update(_images_of(images))
    base.save_state(state)


def upgrade(version, lock, one_way=False):
    state = base.load_state()
    if not state.get("live"):
        raise Stop("Questify is not installed here yet: questify install")
    now = live_facts(state)
    if version == now["version"]:
        base.say(f"{version} is live already; nothing was changed. (New settings? questify install)")
        return
    if not versions.NAME.fullmatch(version):
        raise Stop(f"{version} is not the name of a release: they look like release-20270105-1.")
    if versions.age(version) < versions.age(now["version"]):
        raise Stop(f"{version} is older than the live {now['version']}. To go back one version: questify rollback")
    release = take_over(state, version, ["upgrade", version, *(["--one-way"] if one_way else [])], lock)
    base.say(f"From {now['version']} to {version}")
    settings = checked_settings(installed=True)
    catch_up(state)
    images = versions.images(settings, release, state)
    new = _version(release, images)
    _ask_when_one_way(now, new, one_way)
    base.step("Copying the database and sending the newest changes")
    copies.copy_now("incr")
    moment = base.typed(copies.send())
    base.say(f"          The way back to the data of this very moment: questify restore \"{moment}\"")
    settings = make_secrets(state)
    before = copy.deepcopy(state)
    try:
        state.update(_images_of(images))
        services.raise_all(settings, state)
        base.step("Bringing the tables up to date")
        database.migrate(settings, new, moment)
        cannot = database.unreadable(now["api"])
        pairs.replace(settings, state, new)
    except (Stop, KeyboardInterrupt) as trouble:
        _as_before(state, before, trouble, lock)
    state["previous"] = {**now, "one_way": cannot.why if cannot else ""}
    state["kit"] = version
    note(state, "upgraded", version)
    finish(settings, state)
    back = _only_with_its_data(now, cannot) if cannot else f"To go back: questify rollback (to {now['version']})"
    base.say(f"{version} is live. {back}")


def _ask_when_one_way(now, new, agreed):
    """Stops, until a person agrees, when a migration says that the version that is live could not work with the new tables
    (docs/RELEASE.md, "Going back"). What counts is what that version knows, not what the tables have had: an upgrade that failed may
    have brought some already."""
    cannot = database.unreadable(new["api"])
    if cannot:
        raise Stop(f"{new['version']} cannot work with today's tables ({cannot.why}): it lacks what {cannot.needs or 'another version'} "
                   "brought. Make a release that has it. Nothing was changed.")
    known = {name for name, _ in database.all_migrations(now["api"])}
    reasons = [f"{name}: {why}" for name, why in database.all_migrations(new["api"]) if why and name not in known]
    base.say(f"          {len(database.waiting(new['api']))} migrations to come" + (f"; one-way: {len(reasons)}" if reasons else ""))
    if reasons and not agreed:
        raise Stop("This version changes the tables in a way the live version cannot work with:\n" +
                   "\n".join(f"  - {one}" for one in reasons) +
                   "\n  Neither the automatic way back nor `questify rollback` is possible after it, only a restore, which loses what was "
                   "done since.\n  If that is meant, choose a quiet hour and add --one-way. Nothing was changed.")


def _only_with_its_data(old, cannot):
    """What brings an older version back when it cannot work with today's tables."""
    way = f"questify restore \"{cannot.before}\" --version-before" if cannot.before else "none that this machine knows"
    return (f"{old['version']} cannot work with the tables as they are now ({cannot.why}). The only way back to it takes the data back as "
            f"well, to the moment before that change; whatever was done since is lost:\n  {way}   (docs/RELEASE.md, \"Going back\")")


def _as_before(state, before, trouble, lock):
    """An upgrade that did not work: the old kit sets the machine up again as it was. The tables keep the new migrations, which
    the version before can live with (that is what the one-way rule is for)."""
    state.clear()
    state.update(before)
    base.save_state(state)
    base.step("Setting everything up again as it was before")
    old, now = f"{RELEASES}/{state['kit']}/ops/server/questify", live_facts(state)
    # It works for this command, so under this command's lock.
    done = subprocess.run([old, "settle"], check=False, pass_fds=[lock], env={**os.environ, "QUESTIFY_LOCK": str(lock)})
    note(state, "upgrade failed, went back", now["version"])
    end = "" if done.returncode == 0 else ("\n  Setting up the old services again failed too: see "
                                           f"{LOGS}/questify.log and `questify status`.")
    try:
        cannot = database.unreadable(now["api"])
    except Stop:
        cannot = None
    if cannot:
        end += (f"\n  But it cannot work with the tables as they are now ({cannot.why}). The data of the moment before that change:\n"
                f"  questify restore \"{cannot.before or 'latest'}\"   (docs/RELEASE.md, \"Going back\")")
    raise Stop(f"The upgrade did not work; {now['version']} is live.\n{str(trouble) or 'Stopped at the keyboard.'}{end}")


def settle():
    """What another version's kit asks this one after a failed upgrade: put the services back the way this version wants them."""
    state = base.load_state()
    services.raise_all(catalogue.load(), state)


def rollback():
    """Back to the version that was live before the last upgrade. The tables and this kit stay as they are."""
    state = base.load_state()
    now, before = live_facts(state), state.get("previous")
    if not before:
        why = f"{now['version']} is the only one that ran here, or the last way back was used" if now else "Questify is not installed here"
        raise Stop(f"There is no version to go back to: {why}.")
    settings = checked_settings(installed=True, builds=False)
    catch_up(state)
    must_be_here(before)
    cannot = database.unreadable(before["api"])
    if cannot:
        raise Stop(_only_with_its_data(before, cannot))
    base.say(f"From {now['version']} back to {before['version']}")
    pairs.replace(settings, state, before)
    state["tool"], state["previous"] = before["api"], None
    services.write_down(settings, state)
    note(state, "rolled back", before["version"])
    base.say(f"{before['version']} is live again.")


def must_be_here(version):
    """Stops when somebody cleaned a version's images away."""
    gone = [name for name in (version["api"], version["web"]) if not docker.image_id(name)]
    if gone:
        raise Stop(f"The images of {version['version']} are not on this machine any more ({', '.join(gone)}).")


def finish(settings, state):
    """After every change: the command on the PATH, the dashboard, old things taken away, and a last look from outside."""
    _put_on_path(state["kit"])
    if "monitoring" in settings.on:
        base.step("Starting the dashboard and the alerts")
        try:
            docker.up("monitoring", wait=300)
        except Stop as trouble:
            base.say(f"WARNING: the game runs, but its dashboard and alerts do not:\n{trouble}")
    versions.tidy(state)
    failed = door.wait_until_it_answers(settings, 180)
    for what, sentence in failed:
        base.say(f"WARNING: {what} {sentence}")
    for name in ("WEB_HOST", "CONSOLE_HOST", "API_HOST"):
        found = door.certificate(settings, name)
        if isinstance(found, str):
            base.say(f"WARNING: the certificate of {name}: {found}. " + ("Look at keys/site.crt." if settings.get("site.crt") else
                     "It is made by itself once the name leads here (docs/SERVER.md, \"Names\")."))


def _put_on_path(version):
    link = f"{STATE}/current"
    if not os.path.islink(link) or os.readlink(link) != f"releases/{version}":
        if os.path.lexists(f"{link}.new"):
            os.unlink(f"{link}.new")
        os.symlink(f"releases/{version}", f"{link}.new")
        os.replace(f"{link}.new", link)
    base.folder(f"{ROOT}/usr/local/bin", 0o755)
    base.write(f"{ROOT}/usr/local/bin/questify", "#!/bin/sh\n"
               '[ "$(id -u)" = 0 ] || { echo "questify needs root: sudo questify $*" >&2; exit 1; }\n'
               f'exec {STATE}/current/ops/server/questify "$@"\n', 0o755)
