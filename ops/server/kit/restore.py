"""restore: the database as it was at one moment. First beside the live one, where nobody notices it: rows counted, tables
brought up to the version that will use it, erased people erased again. Then, when a person says so, in its place."""
import datetime
import json
import re

from kit import base, catalogue, copies, database, docker, files, install, machine, pairs, services, versions
from kit.base import PROJECT, Stop

UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"


def moment_of(text, now=None):
    """A time as a person types it: "2027-01-15 14:05" (Riyadh time), "14:05" (today), either with UTC behind it, or latest."""
    now = now or base.now()
    if text == "latest":
        return None
    plain, universal = re.subn(r"\s*(UTC|Z)$", "", text.strip())
    plain = plain.replace("T", " ")
    zone = datetime.timezone.utc if universal else base.RIYADH
    if re.fullmatch(r"\d\d:\d\d(:\d\d)?", plain):
        plain = f"{now.astimezone(zone):%Y-%m-%d} {plain}"
    for form in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"):
        try:
            moment = datetime.datetime.strptime(plain, form).replace(tzinfo=zone)
            break
        except ValueError:
            continue
    else:
        raise Stop(f"\"{text}\" is not a time. Write it like \"2027-01-15 14:05\" (Riyadh time), or write latest.")
    if moment > now:
        raise Stop(f"{base.clock(moment)} has not come yet.")
    return moment.astimezone(datetime.timezone.utc)


def restore(words, lock):
    """The four forms: a time or `latest`, --go-live, --drop."""
    if words.drop:
        return drop()
    if words.go_live:
        return go_live(words.yes)
    if not words.time:
        raise Stop("Which moment? questify restore \"2027-01-15 14:05\" (Riyadh time), or questify restore latest")
    moment = moment_of(words.time)
    state = base.load_state()
    if state.get("restored"):
        raise Stop(f"A database brought back from {state['restored']['name']} is still waiting: put it live with "
                   "`questify restore --go-live`, or throw it away with `questify restore --drop`.")
    if words.version_before and not state.get("previous"):
        raise Stop("This machine knows no version before the live one. Without --version-before the live version gets the data.")
    if state.get("live"):
        settings = install.checked_settings(installed=True, builds=False)
        services.write_down(settings, state)
    else:
        settings = _on_a_new_machine(state, words, lock)
    if words.version_before:
        install.must_be_here(state["previous"])
    return bring_back(settings, state, moment, words.place, state["previous"] if words.version_before else _version_here(state))


def _version_here(state):
    """The version that is live, or the one made ready on a machine where nothing is live yet."""
    return install.live_facts(state) or state["ready"]


def _on_a_new_machine(state, words, lock):
    """Settings and secrets come from the recovery kit; the images are made here."""
    if not versions.this_release():
        version = versions.pick(versions.source(state), None)
        install.take_over(state, version, ["restore", words.time, *(["--from", words.place] if words.place else [])], lock)
    kept, _ = base.read_settings_file(catalogue.SECRETS)
    if not kept:
        raise Stop("This machine has no secrets of an earlier Questify, and the copies are locked with them. Open the recovery kit "
                   "first: questify open-recovery-kit <file> (docs/SERVER.md, \"The recovery kit\").")
    return install.make_ready(state, versions.this_release())


# ---- beside the live one ----------------------------------------------------------------------------------------------

def bring_back(settings, state, moment, place, wanted):
    """Brings the database back beside the live one and makes it fit for the `wanted` version (see install.live_facts)."""
    alive = database.answers()
    # After a disaster, or on a new machine, the live volume is not there; whoever asks the copies needs one to start.
    database.make_volume(state["volume"])
    if alive:
        base.step("Sending the newest changes to the copies")
        copies.send_if_possible()
    place, held = _choose(settings, place)
    size, (_, free) = held["size"], machine.disk()
    # The database itself, the changes while they are replayed (compose.yaml), and the whole copy that --go-live makes at its end. When the
    # live database is lost, nothing matters more than having it back: then only that copy waits for room.
    needed = size * (2.2 if alive else 1.2) + 3 * machine.GB
    if free < needed:
        raise Stop(f"The database{' and a new copy of it need' if alive else ' needs'} {needed / machine.GB:.0f} GB of free room, and only "
                   f"{free / machine.GB:.0f} GB are free. What makes room: docs/SERVER.md, \"QuestifyServerDiskFilling\".")
    name = base.clock(moment) if moment else "the newest change that was kept"
    if not alive and not copies.kept("counts.jsonl"):
        _lists_from_the_copies(settings, state, place, moment)
    if not state.get("restored"):
        _start_beside(settings, state, moment, place, name)
    then = json.loads(docker.inside("restored", "keeper", "counts", what="Counting the rows that came back"))
    compare(then, alive, moment)
    base.step(f"Bringing its tables up to {wanted['version']}")
    database.prepare(settings, wanted["api"], "restored")
    _must_be_readable(state, wanted)
    database.migrate(settings, wanted, base.typed(moment) if moment else "", "restored")
    base.step("Erasing again whoever was erased since")
    database.erase_again(erased_ids(state, alive), settings, "restored", wanted["api"])
    here = _version_here(state)
    state["restored"].update(ready=True, **({"with": wanted} if wanted != here else {}))
    base.save_state(state)
    base.say(f"\nThe database of {name} is ready beside the live one, and the players notice nothing.\n"
             f"  To put it live:       questify restore --go-live          (with {wanted['version']})\n"
             "  To throw it away:     questify restore --drop\n"
             "  To look into it:      docker exec -it "
             f"{docker.container('restored')['Name'].lstrip('/')} psql -U postgres questify")


def _must_be_readable(state, wanted):
    """Tables that a newer Questify changed in a way this version cannot work with must not be touched by it."""
    cannot = database.unreadable(wanted["api"], "restored")
    if not cannot:
        return
    before = " --version-before" if state.get("live") and wanted != _version_here(state) else ""
    ways = [f"questify restore \"{cannot.before}\"{before}        the data before that change"] if cannot.before else []
    if before:
        ways.append(f"the same without{before}        {_version_here(state)['version']} with this data")
    elif state.get("live"):
        ways.append(f"questify upgrade {cannot.needs or 'release-…'}        or a newer one; then the same again")
    else:
        ways.append(f"git -C /opt/questify checkout {cannot.needs or 'release-…'}        or a newer one; then the same again")
    raise Stop(f"{wanted['version']} cannot work with this database ({cannot.why}). Throw it away, questify restore --drop, and then:\n  " +
               "\n  or: ".join(ways))


def _choose(settings, wanted):
    """The local place is quicker; the second one is for the day the local one is gone too."""
    for place in [wanted] if wanted else copies.places(settings):
        if place not in copies.places(settings):
            raise Stop("There is no second place in the settings (BACKUP_S3_ENDPOINT and the others).")
        found = copies.newest(place)
        if found:
            return place, found
    raise Stop("There is no copy to bring back" + (f" {copies.IN_WORDS[wanted]}." if wanted else "."))


def line_at(moment, counts):
    """The line of history that was live at a moment: the one of the last count before it, or else of the first count. Every line begins
    with a count, made before the first visitor is on it. (The next count after the moment would be wrong: after a disaster it is on the
    line that began further back, without what was done in between.)"""
    lines = [(one["at"], one["timeline"]) for one in counts if "timeline" in one]
    if not lines:
        return "latest"
    earlier = [line for at, line in lines if not moment or at <= moment.timestamp()]
    return str(earlier[-1] if earlier else lines[0][1])


def kept_counts():
    """The rows counted every hour, and the line of history each count was made on."""
    return [json.loads(line) for line in copies.kept("counts.jsonl").splitlines() if line.startswith("{")]


def _lists_from_the_copies(settings, state, place, moment):
    """A new machine does not know who was erased, nor which line of history was live when. The newest copy does: it comes back
    first, and makes room again when an earlier moment was asked for."""
    _start_beside(settings, state, None, place, "the newest change that was kept")
    docker.inside("restored", "keeper", "lists", what="Reading who was erased")
    if moment:
        _throw_away(settings, state)


def _start_beside(settings, state, moment, place, name):
    taken = [int(found[1]) for volume in docker.run(["docker", "volume", "ls", "--quiet"]).split()
             if (found := re.fullmatch(rf"{re.escape(PROJECT)}_database-(\d+)", volume))]
    volume = f"{PROJECT}_database-{max([*taken, 1]) + 1}"
    database.make_volume(volume)
    state["restored"] = {"volume": volume, "name": name, "from": place,
                         "moment": f"{moment:%Y-%m-%dT%H:%M:%SZ}" if moment else "latest"}
    base.save_state(state)
    files.write_compose_env(settings, state)
    target = f"{moment:%Y-%m-%d %H:%M:%S}+00" if moment else "latest"
    base.step(f"Bringing back the database of {name}, from the copies {copies.IN_WORDS[place]}")
    try:
        docker.one_off("restored", "database-restore", copies.NUMBERS[place], target, line_at(moment, kept_counts()),
                       timeout=6 * 3600, what="Bringing the copy back")
        base.step("Replaying the changes up to that moment")
        docker.up("restored", wait=900, what="Starting the database that was brought back")
        docker.wait_for(_replayed, 6 * 3600, "The changes were not replayed within six hours.", pause=2)
    except (Stop, KeyboardInterrupt) as trouble:
        _throw_away(settings, state)
        # The second is said by a place that never got anything of the line that was live at that moment.
        if re.search("recovery ended before|recovery target timeline", str(trouble)):
            raise Stop(f"The copies {copies.IN_WORDS[place]} do not reach that moment: the database was gone or switched off then, or the"
                       " copies were. Take an earlier one, or the newest there is:\n  questify restore latest\n"
                       "  Nothing was changed for the players.") from None
        raise Stop(f"{str(trouble) or 'Stopped at the keyboard.'}\n  Nothing was changed for the players.") from None


def _replayed():
    if not docker.is_running("restored"):
        raise Stop(f"The database that was brought back stopped.\n{docker.tail('restored')}")
    return database.answers("restored")


def compare(then, alive, moment):
    """Shows how many rows came back, beside the live database and beside what was written down around that moment."""
    now = json.loads(docker.inside("keeper", "keeper", "counts", what="Counting the live rows")) if alive else None
    tables = {f"{part}.{name}": count for part in ("questify", "questify_media") for name, count in then[part].items()}
    base.say(f"          {len(tables)} tables came back, with {sum(tables.values()):,} rows")
    if now:
        live = {f"{part}.{name}": count for part in ("questify", "questify_media") for name, count in now[part].items()}
        differing = [(name, live.get(name, 0), tables.get(name, 0)) for name in sorted({*live, *tables})
                     if live.get(name, 0) != tables.get(name, 0)]
        if differing:
            base.say(f"          {'table':<44}{'live now':>12}{'came back':>12}{'difference':>12}")
        for name, here, back in differing:
            base.say(f"          {name:<44}{here:>12,}{back:>12,}{back - here:>+12,}")
        base.say(f"          {len(tables) - len(differing)} tables hold exactly as many rows as the live ones")
        _since(moment)
    _against_the_book(tables, moment)


def _since(moment):
    """What the staff did after that moment: it is not in the database that came back, and may have to be done again."""
    if not moment:
        return
    said = database.sql(f"SELECT action || ' ' || count(*) FROM audit_log WHERE at > '{moment:%Y-%m-%d %H:%M:%S}+00' "
                        "AND actor_type <> 'player' GROUP BY action ORDER BY count(*) DESC, action LIMIT 20", name="questify").strip()
    if said:
        base.say("          Done by staff or the system after that moment, so not in it (access taken away must be taken away again):")
        base.say("            " + ", ".join(said.splitlines()))


def _against_the_book(tables, moment):
    """The rows are written down every hour. Between two counts every number must lie between theirs. After the last one tables grow, but
    for those the API tidies by itself, so whatever has fewer rows is shown."""
    book = kept_counts()
    before = [one for one in book if not moment or one["at"] <= moment.timestamp()][-1:]
    if not before:
        return
    # Another database may have gone live before the next count: what that one held says nothing about this one.
    after = [one for one in book if moment and one["at"] >= moment.timestamp()][:1]
    after = [one for one in after if one.get("timeline") == before[0].get("timeline")]
    odd = []
    for name, count in tables.items():
        part, _, table = name.partition(".")
        ends = [one[part].get(table, 0) for one in before + after]
        if count < min(ends) or (after and count > max(ends)):
            odd.append(f"{name} {count:,} (counted {' and '.join(f'{end:,}' for end in ends)})")
    counted = " and ".join(base.clock(datetime.datetime.fromtimestamp(one["at"], datetime.timezone.utc)) for one in before + after)
    words = "fewer or more than expected" if after else "fewer than then"
    base.say(f"          Against the rows counted at {counted}: {len(tables) - len(odd)} tables fit" +
             (f"; {words}: {'; '.join(odd[:10])}" if odd else ""))
    if odd and not after:
        base.say("          Fewer can be right: the API itself removes old sign-ins and pictures that nobody handed in.")


def erased_ids(state, alive):
    """Everybody who was erased, from every list there is: beside the copies, in the live database, in the API's log."""
    text = copies.kept("erased.txt")
    if alive:
        text += database.sql("SELECT target_id FROM audit_log WHERE action IN ('player.delete', 'staff.erase')", name="questify")
    if state.get("live") and docker.container(f"api-{state['live']}"):
        logs = docker.run(["docker", "logs", "--since", "48h", docker.container(f"api-{state['live']}")["Id"]], timeout=300)
        text += "\n".join(re.findall(rf'"event":"player\.deleted".*"player":"({UUID})"', logs))
    return sorted(set(re.findall(UUID, text)))


# ---- in its place -----------------------------------------------------------------------------------------------------

def go_live(sure):
    state = base.load_state()
    waiting = state.get("restored")
    if not waiting:
        raise Stop("No database is waiting. First: questify restore <time>")
    if not waiting.get("ready"):
        raise Stop("The database that was brought back is not ready. Throw it away and start again: questify restore --drop")
    settings = install.checked_settings(installed=True, builds=False)
    # Asked now, while nothing has changed: the database that goes live has to send its changes there. New settings need no `install` before
    # this, which could do nothing on a machine whose database is lost.
    for place in copies.places(settings):
        copies.newest(place, install_first=False)
    now = _version_here(state)
    wanted = waiting.get("with") or now
    install.must_be_here(wanted)
    docker.up("restored", wait=900)
    _must_be_readable(state, wanted)
    unsent = _invitations()
    base.confirm(f"The database of {waiting['name']} takes the place of the live one" +
                 (f", and {wanted['version']} that of {now['version']}" if wanted != now else "") +
                 ". Everything players and staff did since then leaves the site (the old database stays on this machine until you remove "
                 "it). " + (f"{unsent} " if unsent else "") + "Players see \"busy\" for two or three minutes.", sure)
    install.catch_up(state)
    alive, kept = database.answers(), database.holds_a_database()
    if services.live_pair():
        base.step("Closing the door")
        services.lead_to(None)
    for pair in docker.PAIR_PROFILES:
        docker.remove(*pairs.containers(pair))
    if alive:
        base.step("Erasing again whoever was erased in the meantime, and sending the last changes of the old database")
        database.erase_again(erased_ids(state, alive), settings, "restored", wanted["api"])
        copies.send_if_possible()
    if unsent:
        _hold_invitations()
    old = {"volume": state["volume"], "until": f"{base.now():%Y-%m-%dT%H:%M:%SZ}"}
    before = json.loads(json.dumps(state))
    base.step("Putting the database in its place")
    try:
        database.make_it_live()
        docker.remove("restored", "keeper", "database", "redis")
        state.update(volume=waiting["volume"], restored=None, live=None, pairs={}, tool=wanted["api"], ready=wanted)
        base.save_state(state)
        services.raise_all(settings, state)
        copies.open_places(settings)
        copies.send()
        database.migrate(settings, wanted)
        pairs.replace(settings, state, wanted)
    except (Stop, KeyboardInterrupt) as trouble:
        _as_before(settings, state, before, now, alive, trouble)
    del state["ready"]
    if wanted != now:
        state["previous"] = None
    if kept:
        state["old_volumes"] = [*state.get("old_volumes", []), old]
    else:
        docker.run(["docker", "volume", "rm", old["volume"]], what="Removing the empty volume of the lost database")
    install.note(state, f"put the database of {waiting['name']} live", wanted["version"])
    install.finish(settings, state)
    base.step("Making a whole copy of the database that is live now")
    try:
        copies.copy_now("needed")
    except Stop as trouble:
        base.say(f"WARNING: {trouble}\n  The site is live all the same. When that is mended: questify backup now")
    base.say(f"The database of {waiting['name']} is live.")
    if unsent:
        base.say("  Its invitations go out in an hour. In the staff console, under Invitations, cancel those that were sent before.")
    if alive:
        base.say(f"  The old one is kept. When you are sure that nobody needs it: docker volume rm {old['volume']}")


def _invitations():
    """Invitations that had not left at that moment would leave now, some for the second time, and each SMS costs money. What to say
    about them, or nothing."""
    # The tables may be older than invitations are.
    if database.sql("SELECT to_regclass('invitation_channel_hold')", "restored", "questify").strip() == "":
        return ""
    campaigns, messages = database.sql(
        "SELECT (SELECT count(*) FROM invitation_campaign WHERE state IN ('approved', 'sending')),"
        " (SELECT count(*) FROM invitation_recipient WHERE state = 'queued')", "restored", "questify").strip().split("|")
    if campaigns == "0":
        return ""
    return (f"At that moment {campaigns} campaigns of invitations had not finished ({messages} messages); they go on an hour from now, "
            "unless you cancel them in the staff console.")


def _hold_invitations():
    """The pause the API itself makes when the SMS company refuses (`invitation.channel_hold` in docs/RUNBOOK.md); the console shows it."""
    database.sql("INSERT INTO invitation_channel_hold (channel, hold_until, code) "
                 "SELECT channel, now() + interval '1 hour', 'restored' FROM unnest(ARRAY['push', 'sms', 'email']) AS channel "
                 "ON CONFLICT (channel) DO UPDATE SET hold_until = greatest(invitation_channel_hold.hold_until, excluded.hold_until), "
                 "code = excluded.code", "restored", "questify")


def _as_before(settings, state, before, now, alive, trouble):
    """Nothing is lost: the database that was brought back waits again, and the old one, where there is one, is still in its own volume."""
    base.step("Something went wrong; setting everything up again as it was before")
    docker.remove("keeper", "database", "redis")
    state.clear()
    state.update(before)
    base.save_state(state)
    files.write_compose_env(settings, state)
    said = f"{str(trouble) or 'Stopped at the keyboard.'}\n  The database that was brought back still waits."
    if not alive:
        raise Stop(f"{said} The door stays closed, because there is no old database to go back to: mend what is wrong, then "
                   "questify restore --go-live") from None
    state.update(live=None, pairs={})
    services.raise_all(settings, state)
    docker.up("keeper", wait=300)
    # This also writes down that its line of history is the live one again (`line_at`).
    copies.send_if_possible()
    pairs.replace(settings, state, now)
    raise Stop(f"{said} The old one is live again.") from None


def drop():
    state = base.load_state()
    if not state.get("restored"):
        raise Stop("No database is waiting; there is nothing to throw away.")
    _throw_away(catalogue.load(), state)
    base.say("The database that was brought back is gone. The live one was never touched.")


def _throw_away(settings, state):
    volume = state["restored"]["volume"]
    if volume == state["volume"]:
        raise Stop("That is the live database. Nothing was removed.")
    docker.remove("restored")
    docker.run(["docker", "volume", "rm", volume], what="Removing the database that was brought back")
    state["restored"] = None
    base.save_state(state)
    files.write_compose_env(settings, state)
