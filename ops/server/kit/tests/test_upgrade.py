"""upgrade and rollback: what may stop them before anything changes, and what they put back when something fails."""
import copy
import datetime
import unittest
from unittest import mock

from kit import copies, database, docker, install, main
from kit.base import Stop
from kit.tests.tables import SETTINGS, Tables

OLD, NEW, NEWER = "release-20270105-9", "release-20270105-10", "release-20270106-1"
BEFORE = {
    "live": "a", "pairs": {"a": {"version": OLD, "commit": "f00", "api": "api:old", "web": "web:old"}}, "kit": OLD, "tool": "api:old",
    "database_image": "database:old", "monitoring_image": "monitoring:old", "volume": "questify_database-1", "secrets": [],
}
MOMENT = datetime.datetime(2027, 1, 5, 20, 0, 7, tzinfo=datetime.timezone.utc)
TYPED = "2027-01-05 23:00:07"
GONE = "versions without it write to a column that is gone"


class Upgrade(unittest.TestCase):
    def setUp(self):
        self.state, self.said = copy.deepcopy(BEFORE), []
        self.tables = Tables(**{"api:9": {"0300.sql": ""}, "api:10": {"0300.sql": "", "0301.sql": ""},
                                "api:1": {"0300.sql": "", "0301.sql": "", "0302.sql": ""}})
        self.tables.had["database"] = {"0300.sql"}
        self.state["tool"] = self.state["pairs"]["a"]["api"] = "api:9"
        self.before = copy.deepcopy(self.state)
        self.settle = mock.Mock(return_value=mock.Mock(returncode=0))
        self.did = mock.Mock()
        self.did.versions.NAME, self.did.versions.age = install.versions.NAME, install.versions.age
        self.did.versions.images.side_effect = lambda _settings, release, _state: {
            part: f"{part}:{release['version'].rpartition('-')[2]}" for part in ("api", "web", "database", "monitoring")}
        self.did.copies.send.return_value = MOMENT
        self.did.docker.image_id.return_value = "sha256:1"
        self.did.pairs.replace.side_effect = self.replace
        self.did.migrate.side_effect = database.migrate
        parts = {name: getattr(self.did, name) for name in ("versions", "copies", "services", "pairs", "docker")}
        for patch in (
            *self.tables.patches(),
            mock.patch.object(database, "migrate", self.did.migrate),
            mock.patch.multiple(install, **parts, finish=mock.DEFAULT, catch_up=mock.DEFAULT, checked_settings=mock.DEFAULT,
                                make_secrets=lambda _state: SETTINGS,
                                take_over=lambda _state, version, *_: {"version": version, "commit": "c0ffee"}),
            mock.patch.multiple(install.base, load_state=lambda: self.state, save_state=mock.DEFAULT, step=mock.DEFAULT,
                                say=lambda text="": self.said.append(text)),
            mock.patch.object(install.subprocess, "run", self.settle),
        ):
            patch.start()
            self.addCleanup(patch.stop)

    @staticmethod
    def replace(_settings, state, version):
        state["pairs"], state["live"] = {"a": version}, "a"

    def changed_nothing(self):
        self.did.copies.copy_now.assert_not_called()
        self.did.services.raise_all.assert_not_called()
        self.did.pairs.replace.assert_not_called()
        self.assertEqual(self.before, self.state)

    def live(self):
        return install.live_facts(self.state)["version"]

    def test_a_good_one_copies_first_and_leaves_a_way_back(self):
        install.upgrade(NEW, 0)
        order = [name for name, *_ in self.did.method_calls
                 if name in ("copies.copy_now", "copies.send", "services.raise_all", "migrate", "pairs.replace")]
        self.assertEqual(["copies.copy_now", "copies.send", "services.raise_all", "migrate", "pairs.replace"], order)
        self.assertEqual((OLD, ""), (self.state["previous"]["version"], self.state["previous"]["one_way"]))
        self.assertEqual((NEW, "api:10", "database:10"), tuple(self.state[one] for one in ("kit", "tool", "database_image")))
        self.assertEqual({"0301.sql": [NEW, "", TYPED]}, self.tables.brought["database"])
        self.assertIn("To go back: questify rollback", self.said[-1])

    def test_an_older_one_the_same_one_and_nonsense_change_nothing(self):
        for version, words in (("release-20270105-8", "older than the live"), ("v2", "not the name of a release")):
            with self.assertRaisesRegex(Stop, words):
                install.upgrade(version, 0)
        install.upgrade(OLD, 0)
        self.assertIn("live already", self.said[-1])
        self.changed_nothing()

    def test_a_one_way_change_of_the_tables_needs_a_persons_word(self):
        self.tables.images["api:10"]["0301.sql"] = GONE
        with self.assertRaisesRegex(Stop, f"0301.sql: {GONE}(.|\n)*--one-way"):
            install.upgrade(NEW, 0)
        self.changed_nothing()
        install.upgrade(NEW, 0, one_way=True)
        self.assertIn(GONE, self.state["previous"]["one_way"])
        # From there no `rollback` may start the old version on tables it cannot read. Its data has to come back with it.
        with self.assertRaisesRegex(Stop, f'questify restore "{TYPED}" --version-before'):
            install.rollback()
        self.assertEqual(NEW, self.live())

    def test_whatever_fails_the_old_kit_puts_the_old_services_back(self):
        for step in ("services.raise_all", "migrate", "pairs.replace"):
            for trouble, reason in ((docker.Failed("It broke", "", 1), "It broke"), (KeyboardInterrupt(), "Stopped at the keyboard")):
                with self.subTest(step=step, trouble=trouble):
                    self.state = copy.deepcopy(self.before)
                    self.settle.reset_mock()
                    function = self.did
                    for name in step.split("."):
                        function = getattr(function, name)
                    usual, function.side_effect = function.side_effect, trouble
                    with self.assertRaisesRegex(Stop, f"did not work; {OLD} is live\\.\n{reason}"):
                        install.upgrade(NEW, 7)
                    function.side_effect = usual
                    self.assertEqual(self.before, {name: value for name, value in self.state.items() if name != "history"})
                    # Under this command's own lock, or it would wait for itself.
                    self.assertRegex(self.settle.call_args[0][0][0], f"/{OLD}/ops/server/questify$")
                    self.assertEqual([7], self.settle.call_args[1]["pass_fds"])
                    self.assertEqual("7", self.settle.call_args[1]["env"]["QUESTIFY_LOCK"])
                    self.assertEqual("upgrade failed, went back", self.state["history"][-1]["what"])

    def fail(self, version, **words):
        """An upgrade whose tables are changed already when it fails."""
        self.did.pairs.replace.side_effect = Stop("It broke")
        with self.assertRaises(Stop) as stopped:
            install.upgrade(version, 0, **words)
        self.did.pairs.replace.side_effect = self.replace
        return str(stopped.exception)

    def test_a_one_way_change_of_an_upgrade_that_failed_is_not_forgotten(self):
        self.tables.images["api:10"]["0301.sql"] = self.tables.images["api:1"]["0301.sql"] = GONE
        self.assertRegex(self.fail(NEW, one_way=True), f'(?s){OLD} is live.*cannot work with the tables.*questify restore "{TYPED}"')
        # The next version brings nothing one-way itself. The live one still cannot be gone back to, so a person has to agree again.
        self.did.copies.send.return_value = MOMENT + datetime.timedelta(days=1)
        with self.assertRaisesRegex(Stop, "--one-way"):
            install.upgrade(NEWER, 0)
        install.upgrade(NEWER, 0, one_way=True)
        with self.assertRaisesRegex(Stop, f'questify restore "{TYPED}" --version-before'):
            install.rollback()

    def test_a_version_that_lacks_what_another_one_did_to_the_tables_is_refused(self):
        self.tables.images["api:10"]["0301.sql"] = GONE
        del self.tables.images["api:1"]["0301.sql"]
        self.fail(NEW, one_way=True)
        with self.assertRaisesRegex(Stop, f"{NEWER} cannot work with today's tables .*lacks what {NEW} brought"):
            install.upgrade(NEWER, 0, one_way=True)

    def test_what_a_failed_upgrade_added_to_the_tables_disturbs_nobody(self):
        said = self.fail(NEW)
        self.assertNotIn("cannot work", said)
        del self.tables.images["api:1"]["0301.sql"]
        install.upgrade(NEWER, 0)
        install.rollback()
        self.assertEqual(OLD, self.live())

    def test_rollback_returns_once_and_only_with_its_images(self):
        install.upgrade(NEW, 0)
        self.did.docker.image_id.return_value = None
        with self.assertRaisesRegex(Stop, "not on this machine any more"):
            install.rollback()
        self.did.docker.image_id.return_value = "sha256:1"
        install.rollback()
        self.assertEqual((OLD, "api:9"), (self.live(), self.state["tool"]))
        with self.assertRaisesRegex(Stop, "no version to go back to"):
            install.rollback()


    def test_new_settings_work_on_a_full_disk(self):
        """Fewer days of copies is a setting, and `install` puts it to work. It asks for room only when it has to build."""
        self.did.versions.this_release.return_value = {"version": OLD}
        self.did.copies.places.return_value = []
        with mock.patch.object(install, "make_secrets", return_value=mock.Mock(on={"monitoring"})), \
                mock.patch.object(install.base, "read", return_value=f'{{"version": "{OLD}", "commit": "f00"}}'):
            install.install(None, 0)
            self.assertEqual([mock.call(installed=True, builds=False)], install.checked_settings.call_args_list)
            self.did.versions.images.assert_not_called()
            self.did.docker.image_id.return_value = None
            install.install(None, 0)
        self.assertEqual(mock.call(installed=True), install.checked_settings.call_args)
        self.did.versions.images.assert_called_once()

    def test_a_new_place_gets_its_first_copy_and_the_others_no_new_one(self):
        """A whole copy in every place could fill the disk."""
        self.did.versions.this_release.return_value = {"version": OLD}
        self.did.copies.places.return_value = ["local", "second"]
        self.did.copies.newest.side_effect = lambda place: place == "local"
        with mock.patch.object(install, "make_secrets", return_value=mock.Mock(on=set())):
            install.install(None, 0)
        self.did.copies.copy_now.assert_called_once_with("needed")


class Room(unittest.TestCase):
    """How much of the disk must be free, in GB."""

    def asked(self, how_the_images_come, **words):
        settings = mock.Mock(problems=[], get=lambda _: how_the_images_come)
        with mock.patch.multiple(install.catalogue, write_settings_file=mock.DEFAULT, load=lambda: settings), \
                mock.patch.object(install.machine, "check", return_value=[]) as check:
            install.checked_settings(**words)
        return check.call_args[0][1]

    def test_a_version_needs_more_when_it_is_built_here(self):
        self.assertEqual((30, 15), (self.asked("build", installed=False), self.asked("pull", installed=False)))
        self.assertEqual((15, 5), (self.asked("build", installed=True), self.asked("pull", installed=True)))

    def test_whatever_brings_no_version_needs_none(self):
        self.assertEqual(0, self.asked("build", installed=True, builds=False))

    def test_a_machine_that_runs_is_ready_and_told_what_the_next_version_needs(self):
        for live, last, warned in ((None, "Not ready yet: mend the lines that begin with STOP.", False), ("a", "Ready.", True)):
            said = []
            settings = mock.Mock(problems=[], features={}, on={"alert-email"}, get=lambda _: "build", off=lambda: [])
            with self.subTest(live=live), mock.patch.multiple(main.catalogue, write_settings_file=lambda: "", load=lambda: settings), \
                    mock.patch.multiple(main.base, load_state=lambda live=live: {"live": live}, say=said.append), \
                    mock.patch.multiple(main.machine, disk=lambda: (100 * main.machine.GB, 12 * main.machine.GB), _system=lambda: [],
                                        _programs=lambda _: [], _ports=lambda _: [], _names=lambda _: []):
                self.assertEqual(int(live is None), main.check())
            self.assertEqual(last, said[-1].strip())
            self.assertEqual(warned, "  WARN  the next version has to wait until 15 GB are free" in said)


class SecondPlaceAway(unittest.TestCase):
    """A version may have to go in on the very day the store of the copies is down."""

    def test_the_sentence_says_how_to_go_on_without_it(self):
        for said, told in (("the copy to the second place FAILED", True), ("ERROR: [041]: repo2: unable to load", True),
                           ("the copy to the local place FAILED", False),
                           ("the copy to the local place FAILED\nthe second place has a new copy, made in 5 seconds", False)):
            failed = docker.Failed("Copying the database failed", said, 1)
            with self.subTest(said), mock.patch.object(copies.docker, "inside", side_effect=failed), self.assertRaises(Stop) as stopped:
                copies.copy_now()
            self.assertIn("Copying the database failed", str(stopped.exception))
            self.assertEqual(told, "BACKUP_SECOND_PLACE=off" in str(stopped.exception))

    def test_a_database_that_waits_to_go_live_needs_no_install_first(self):
        """`install` does nothing on a machine whose database is lost."""
        silent = docker.Failed("Asking the copies failed", "ERROR: [103]: unable to load info file", 103)
        for options, words in (({}, "settings.env, run `questify install`, then this again"),
                               ({"install_first": False}, "settings.env, then this again")):
            with self.subTest(options), mock.patch.object(copies, "_keeper", side_effect=silent), self.assertRaises(Stop) as stopped:
                copies.newest("second", **options)
            self.assertIn(f"write BACKUP_SECOND_PLACE=off into {words}", str(stopped.exception))


class Turns(unittest.TestCase):
    """The keeper does one long job at a time, and its own may be at work when a person asks for one."""

    def copy(self, busy):
        asked, said = [], []

        def inside(_service, _keeper, word, *_words, **_options):
            asked.append(word)
            if word == "busy" and busy is None:
                raise docker.Failed("The keeper failed", "keeper: unknown word busy", 64)
            return busy if word == "busy" else ""
        with mock.patch.object(copies.docker, "inside", inside), mock.patch.object(copies.base, "say", said.append):
            copies.copy_now()
        self.assertEqual(["busy", "backup"], asked)
        return said

    def test_whoever_waits_is_told_what_for(self):
        self.assertIn("Waiting for the weekly restore test to finish first", self.copy("the weekly restore test\n")[0])
        self.assertEqual([], self.copy(""))

    def test_the_keeper_of_an_older_version_need_not_know_the_question(self):
        self.assertEqual([], self.copy(None))


class CutOff(unittest.TestCase):
    """The machine lost its power in the middle of a switch: the door knows better than the notes."""

    def test_goes_on_from_the_pair_the_door_leads_to(self):
        state = {**copy.deepcopy(BEFORE), "pairs": {"a": {"version": OLD}, "b": {"version": NEW}}}
        removed = mock.Mock()
        with mock.patch.multiple(install.services, live_pair=lambda: "b"), \
                mock.patch.multiple(install.docker, container=lambda _: {"Id": "1"}, remove=removed), \
                mock.patch.multiple(install.base, save_state=mock.DEFAULT, say=mock.DEFAULT):
            install.catch_up(state)
        self.assertEqual("b", state["live"])
        removed.assert_called_once_with("api-a", "web-a")


class FromTheCheckout(unittest.TestCase):
    """The git checkout may stand anywhere: a command started from it goes on with the kit of the release that is on this machine."""

    def start(self, *words, state):
        def take_over(_state, release, arguments, _lock):
            raise Stop(f"on to {release} {arguments}")
        with mock.patch.object(main.base, "load_state", lambda: state), mock.patch.object(main.versions, "this_release", lambda: None), \
                mock.patch.object(main, "_changing", lambda *_: "changed"), mock.patch.object(install, "take_over", take_over):
            return main._run(list(words))

    def test_hands_over_unless_the_word_chooses_a_release_itself(self):
        for words in (("restore", "--go-live", "--yes"), ("rollback",), ("backup", "now"), ("staff", "export", "a@b.example")):
            with self.subTest(words), self.assertRaisesRegex(Stop, f"on to {OLD} .*'{words[0]}'"):
                self.start(*words, state=BEFORE)
        for words in (("install",), ("upgrade", NEW)):
            self.assertEqual("changed", self.start(*words, state=BEFORE))

    def test_goes_on_itself_on_an_empty_machine(self):
        self.assertEqual("changed", self.start("restore", "latest", state={}))
