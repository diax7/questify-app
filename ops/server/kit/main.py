"""The words of the command, and how each one ends."""
import argparse
import getpass
import signal
import sys

from kit import base, catalogue, copies, docker, install, machine, people, restore, status, versions
from kit.base import Stop

ABOUT = """Questify on our own server (docs/SERVER.md). Every command is safe to repeat.

  questify check                     what is missing before an installation, and which features are off
  questify install                   the first installation; later: puts new settings to work
  questify upgrade <version>         a new version, with a copy before it and a way back by itself
  questify rollback                  back to the version before
  questify backup now                a whole copy of the data, now
  questify restore <time | latest>   the data as it was, beside the live site; then --go-live or --drop
  questify status                    is everything well?
  questify first-admin <email>       the first platform owner
  questify staff <words>             what docs/RUNBOOK.md does with `node staff.cjs`: accounts of the staff
  questify test-alert                a test message to the people on duty
  questify recovery-kit <file>       settings and secrets in one locked file, for the day this machine is gone
  questify open-recovery-kit <file>  the same file, on a new machine
"""


def _words():
    parser = argparse.ArgumentParser(prog="questify", usage=argparse.SUPPRESS, description=ABOUT,
                                     formatter_class=argparse.RawDescriptionHelpFormatter, add_help=False)
    parser.error = lambda message: (_ for _ in ()).throw(Stop(f"{message}\n\n{ABOUT}"))
    verbs = parser.add_subparsers(dest="word", metavar="")

    def verb(name):
        one = verbs.add_parser(name, add_help=False, usage=argparse.SUPPRESS)
        one.error = parser.error
        return one
    for name in ("check", "status", "rollback", "test-alert", "settle", "help"):
        verb(name)
    verb("install").add_argument("version", nargs="?")
    up = verb("upgrade")
    up.add_argument("version")
    up.add_argument("--one-way", action="store_true")
    verb("backup").add_argument("when", choices=["now"])
    back = verb("restore")
    back.add_argument("time", nargs="*")
    back.add_argument("--from", dest="place", choices=list(copies.NUMBERS))
    back.add_argument("--version-before", action="store_true")
    back.add_argument("--go-live", action="store_true")
    back.add_argument("--drop", action="store_true")
    back.add_argument("--yes", action="store_true")
    verb("first-admin").add_argument("email")
    verb("staff").add_argument("words", nargs=argparse.REMAINDER)
    verb("recovery-kit").add_argument("file")
    verb("open-recovery-kit").add_argument("file")
    return parser


def check():
    """Shows everything about the settings and the machine; never a value."""
    made = catalogue.write_settings_file()
    if made:
        base.say(f"{catalogue.SETTINGS} {'was made: fill it in' if made == 'made' else 'has new names at its end'}, then run this again.")
    settings, state = catalogue.load(), base.load_state()
    base.say(f"\nSettings in {catalogue.SETTINGS} and keys in {base.KEYS}/")
    for name, sentence in settings.problems:
        base.say(f"  STOP  {name} {sentence}".replace("  STOP   ", "  STOP  "))
    if not settings.problems:
        base.say("  ok    everything that must be there is there")
    base.say("\nFeatures")
    for key, feature in settings.features.items():
        if key in settings.on:
            base.say(f"  on    {feature['title']}")
    for feature, needs in settings.off():
        base.say(f"  {'WARN' if feature.get('warn') else 'off '}  {feature['title']}: {feature['off']} It needs {', '.join(needs)}")
    if not settings.on & {"alert-email", "alert-webhook"}:
        base.say("  WARN  nobody is told when something breaks: set up alerts by email or to a webhook")
    base.say("\nThis machine")
    good, building, live = not settings.problems, settings.get("IMAGES") == "build", bool(state.get("live"))
    needed = machine.room_needed(live, building)
    for verdict, sentence in machine.check(settings, 0 if live else needed, building):
        good = good and verdict != "stop"
        base.say(f"  {'STOP' if verdict == 'stop' else 'WARN' if verdict == 'warn' else 'ok  '}  {sentence}")
    if live and machine.disk()[1] < needed * machine.GB:
        base.say(f"  WARN  the next version has to wait until {needed} GB are free")
    base.say("\nReady." if good else "\nNot ready yet: mend the lines that begin with STOP.")
    return 0 if good else 1


def backup_now():
    if not base.load_state().get("live"):
        raise Stop("Questify is not installed here yet: questify install")
    base.step("Copying the whole database to every place")
    copies.copy_now()
    moment = copies.send()
    base.say(f"Done. Every place holds everything up to {base.clock(moment)}.")


def _ask(question):
    return getpass.getpass(question) if sys.stdin.isatty() else sys.stdin.readline()


def _changing(words, lock):
    """The commands that change something: one at a time."""
    if words.word == "install":
        install.install(words.version, lock)
    elif words.word == "upgrade":
        install.upgrade(words.version, lock, words.one_way)
    elif words.word == "rollback":
        install.rollback()
    elif words.word == "settle":
        install.settle()
    elif words.word == "backup":
        backup_now()
    elif words.word == "restore":
        words.time = " ".join(words.time)
        restore.restore(words, lock)
    elif words.word == "first-admin":
        people.first_admin(words.email)
    elif words.word == "staff":
        people.staff(*words.words)
    elif words.word == "test-alert":
        people.test_alert()
    elif words.word == "recovery-kit":
        people.recovery_kit(words.file)
    elif words.word == "open-recovery-kit":
        people.open_recovery_kit(words.file, _ask)
    return 0


def _run(arguments):
    words = _words().parse_args(arguments)
    if words.word in (None, "help"):
        print(ABOUT)
        return 0
    if words.word == "check":
        return check()
    if words.word == "status":
        return status.status()
    with base.only_one(words.word) as lock:
        base.log(f"==== questify {words.word}")
        state = base.load_state()
        # Started from the git checkout, which may stand anywhere: the kit of the release that is on this machine goes on. Only what
        # chooses a release itself does not need it: a new version, and bringing the data back where nothing is live.
        chooses = words.word in ("install", "upgrade") or (words.word == "restore" and words.time and not state.get("live"))
        if state.get("kit") and not versions.this_release() and not chooses:
            install.take_over(state, state["kit"], arguments, lock)
        return _changing(words, lock)


def main(arguments):
    # A lost connection must not stop an upgrade half-way: the work goes on, and the log tells the rest.
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    signal.signal(signal.SIGTERM, signal.getsignal(signal.SIGINT))
    try:
        return _run(arguments)
    except Stop as stop:
        base.say(f"\nSTOPPED: {stop}")
        return 1
    except KeyboardInterrupt:
        base.say("\nSTOPPED at the keyboard. Run the same command again to finish it.")
        return 130
    except PermissionError as error:
        base.say(f"\nSTOPPED: {error.strerror}: {error.filename}. This command needs root: put sudo in front of it.")
        return 1
    except docker.subprocess.SubprocessError as error:
        base.say(f"\nSTOPPED: {error}")
        return 1
