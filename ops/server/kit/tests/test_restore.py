"""restore: which moment, which line of history, which version can read it, who is erased again, and the way back of --go-live."""
import copy
import datetime
import json
import unittest
from unittest import mock

from kit import restore
from kit.base import Stop
from kit.tests.tables import SETTINGS, Tables

UTC = datetime.timezone.utc
NOW = datetime.datetime(2027, 1, 15, 22, 30, tzinfo=UTC)
ANA, BADR, CELIA = (f"0190a1b2-0000-7000-8000-00000000000{n}" for n in (1, 2, 3))


class Moment(unittest.TestCase):
    def test_reads_what_people_type(self):
        for text, hour, minute, second, day in (
            ("2027-01-15 14:05", 11, 5, 0, 15), ("2027-01-15 14:05:09", 11, 5, 9, 15), ("2027-01-15T14:05", 11, 5, 0, 15),
            ("2027-01-15 14:05 UTC", 14, 5, 0, 15), ("2027-01-15T14:05:09Z", 14, 5, 9, 15),
            # It is half past one at night in Riyadh, on the 16th already.
            ("01:05", 22, 5, 0, 15), ("14:05 UTC", 14, 5, 0, 15),
        ):
            with self.subTest(text):
                self.assertEqual(datetime.datetime(2027, 1, day, hour, minute, second, tzinfo=UTC), restore.moment_of(text, NOW))
        self.assertIsNone(restore.moment_of("latest", NOW))

    def test_refuses_what_is_not_a_time_or_has_not_come(self):
        for text in ("yesterday", "15/01/2027 14:05", "2027-13-01 10:00", "", "25:00"):
            with self.subTest(text), self.assertRaisesRegex(Stop, "is not a time"):
                restore.moment_of(text, NOW)
        with self.assertRaisesRegex(Stop, "has not come yet"):
            restore.moment_of("2027-01-16 01:31", NOW)


def count(hour, line=1, **tables):
    at = datetime.datetime(2027, 1, 15, hour, tzinfo=UTC).timestamp()
    return {"at": at, "timeline": line, "questify": tables, "questify_media": {}}


class Book(unittest.TestCase):
    """The rows counted every hour, and the line of history each count was made on."""

    def test_finds_the_line_that_was_live(self):
        # The disaster was after 11; what came back at 13 is on a line that begins before it.
        book = [count(10), count(11), count(13, line=3), count(14, line=3)]
        for (hour, minute), line in {(9, 0): "1", (10, 30): "1", (12, 59): "1", (13, 0): "3", (20, 0): "3"}.items():
            with self.subTest(hour=hour, minute=minute):
                self.assertEqual(line, restore.line_at(datetime.datetime(2027, 1, 15, hour, minute, tzinfo=UTC), book))
        self.assertEqual("3", restore.line_at(None, book))
        self.assertEqual("latest", restore.line_at(NOW, []))

    def compare(self, moment, **came_back):
        said = []
        book = [count(10, player=5, quest=9), count(12, player=8, quest=9)]
        with mock.patch.object(restore, "kept_counts", lambda: book), mock.patch.object(restore.base, "say", said.append):
            restore._against_the_book({f"questify.{name}": n for name, n in came_back.items()}, moment)
        return "".join(said)

    def test_shows_tables_that_hold_too_few_or_too_many_rows(self):
        between = datetime.datetime(2027, 1, 15, 11, tzinfo=UTC)
        self.assertIn("2 tables fit", self.compare(between, player=6, quest=9))
        self.assertIn("1 tables fit; fewer or more than expected: questify.player 4 (counted 5 and 8)",
                      self.compare(between, player=4, quest=9))
        self.assertIn("questify.quest 10 (counted 9 and 9)", self.compare(between, player=6, quest=10))
        # After the last count tables may have grown. Fewer rows are shown, but they can be right.
        self.assertRegex(self.compare(None, player=80, quest=9), "2 tables fit$")
        self.assertRegex(self.compare(None, player=7, quest=9),
                         r"1 tables fit; fewer than then: questify\.player 7 \(counted 8\) +Fewer can be right: the API itself")

    def test_a_count_on_another_line_of_history_says_nothing(self):
        """What came back after the disaster began before 11, so it holds fewer players than there were then."""
        said, moment = [], datetime.datetime(2027, 1, 15, 11, tzinfo=UTC)
        with (mock.patch.object(restore, "kept_counts", lambda: [count(10, player=5), count(13, line=3, player=6)]),
              mock.patch.object(restore.base, "say", said.append)):
            restore._against_the_book({"questify.player": 7}, moment)
        self.assertRegex("".join(said), "counted at [^ ]+ 13:00:00 Riyadh time: 1 tables fit$")


class Erased(unittest.TestCase):
    def test_gathers_everybody_from_every_list_once(self):
        log = "\n".join(json.dumps(line, separators=(",", ":")) for line in (
            {"event": "player.deleted", "reqId": BADR, "player": CELIA}, {"event": "player.seen", "player": BADR}))
        with mock.patch.object(restore.copies, "kept", lambda _: f"2027-01-15T10:00:00Z {ANA}\n"), \
                mock.patch.object(restore.database, "sql", lambda *_, **__: f"{ANA}\n"), \
                mock.patch.multiple(restore.docker, container=lambda _: {"Id": "1"}, run=lambda *_, **__: log):
            self.assertEqual([ANA, CELIA], restore.erased_ids({"live": "a"}, alive=True))


def version(number, commit="f00"):
    return {"version": f"release-20270105-{number}", "commit": commit, "api": f"api:{number}", "web": f"web:{number}"}


OLD, NEW = version(1), version(2, "c0ffee")
GONE = "versions without it write to a column that is gone"
# The moment before the upgrade to NEW, and one after it.
BEFORE, AFTER = "2027-01-05 23:00:07", "2027-01-06 10:00"


class Machine(unittest.TestCase):
    """A machine that runs OLD, and databases that remember their migrations (tables.py)."""

    def setUp(self):
        self.state = {"live": "a", "pairs": {"a": OLD}, "kit": NEW["version"], "tool": "api:1", "volume": "questify_database-1"}
        self.tables = Tables(**{"api:1": {"0300.sql": ""}, "api:2": {"0300.sql": "", "0301.sql": ""}})
        self.tables.had["database"] = {"0300.sql"}
        self.alive, self.said, self.did = True, [], mock.Mock()
        self.did.docker.PAIR_PROFILES = ("a", "b")
        self.did.docker.inside.return_value = "{}"
        self.did.docker.container.return_value = {"Name": "/questify-restored-1"}
        self.did.pairs.containers = restore.pairs.containers
        self.did.pairs.replace.side_effect = self.replace
        self.did.database.answers.side_effect = lambda *_: self.alive
        self.did.database.holds_a_database.side_effect = lambda *_: self.alive
        self.did.database.make_it_live.side_effect = self.make_it_live
        self.did.copies.places.return_value = ["local"]
        self.did.install.live_facts = restore.install.live_facts
        self.did.install.checked_settings.return_value = SETTINGS
        parts = {name: getattr(self.did, name) for name in ("docker", "copies", "install", "services", "pairs")}
        whole = {name: getattr(self.did.database, name) for name in ("answers", "holds_a_database", "make_it_live", "make_volume",
                                                                     "prepare", "erase_again")}
        for patch in (*self.tables.patches(), mock.patch.multiple(restore.database, **whole),
                      mock.patch.multiple(restore, **parts, erased_ids=lambda *_: [ANA], compare=mock.DEFAULT, _start_beside=self.start,
                                          _choose=lambda *_: ("local", {"size": 1}), _on_a_new_machine=lambda *_: SETTINGS),
                      mock.patch.multiple(restore.files, write_compose_env=mock.DEFAULT),
                      mock.patch.multiple(restore.machine, disk=lambda: (100 * restore.machine.GB, 90 * restore.machine.GB)),
                      mock.patch.multiple(restore.base, load_state=lambda: self.state, save_state=mock.DEFAULT, step=mock.DEFAULT,
                                          now=lambda: NOW, say=lambda text="": self.said.append(text))):
            patch.start()
            self.addCleanup(patch.stop)

    @staticmethod
    def replace(_settings, state, wanted):
        state["pairs"], state["live"] = {"a": wanted}, "a"

    def make_it_live(self):
        self.tables.had["database"], self.tables.brought["database"] = self.tables.had["restored"], self.tables.brought["restored"]

    def start(self, _settings, state, _moment, _place, name):
        self.tables.copy()
        state["restored"] = {"volume": "questify_database-2", "name": name}

    def had_new(self, one_way=""):
        """NEW was here, and is not any more: it was gone back from, or it failed after its migrations."""
        self.tables.images["api:2"]["0301.sql"] = one_way
        self.tables.had["database"] = {"0300.sql", "0301.sql"}
        self.tables.brought["database"] = {"0301.sql": [NEW["version"], one_way, BEFORE]}

    def bring_back(self, time=AFTER, version_before=False):
        self.state.pop("restored", None)
        restore.restore(mock.Mock(drop=False, go_live=False, time=time, place=None, version_before=version_before), 0)
        return self.state["restored"]

    def refused(self, *ways, **words):
        """Nothing goes near the tables, and the sentence names the ways out."""
        with self.assertRaisesRegex(Stop, "cannot work with this database") as stopped:
            self.bring_back(**words)
        self.assertNotIn("ready", self.state["restored"])
        self.did.database.erase_again.assert_not_called()
        said = str(stopped.exception)
        self.assertEqual(list(ways), [line.strip().removeprefix("or: ").split("     ")[0] for line in said.splitlines()[1:]])


class Beside(unittest.TestCase):
    def test_says_in_plain_words_that_the_copies_do_not_reach_a_moment(self):
        """Either that line of history ends before it, or this place never got anything of the line."""
        for said in ("recovery ended before configured recovery target was reached", "recovery target timeline 4 does not exist"):
            with self.subTest(said), mock.patch.multiple(restore, docker=mock.DEFAULT, _throw_away=mock.DEFAULT,
                                                         kept_counts=lambda: []), \
                    mock.patch.multiple(restore.database, make_volume=mock.DEFAULT), \
                    mock.patch.multiple(restore.files, write_compose_env=mock.DEFAULT), \
                    mock.patch.multiple(restore.base, save_state=mock.DEFAULT, step=mock.DEFAULT):
                restore.docker.run.return_value = ""
                restore.docker.up.side_effect = Stop(f"Starting it failed:\n  FATAL:  {said}")
                with self.assertRaisesRegex(Stop, "The copies in the second place do not reach that moment"):
                    restore._start_beside(SETTINGS, {}, NOW, "second", "that moment")
                restore._throw_away.assert_called_once()


class BringBack(Machine):
    """Any moment comes back for the version that runs here, as long as that version can work with its tables."""

    def test_after_a_rollback_or_an_upgrade_that_failed(self):
        self.had_new()
        for time in (AFTER, "latest"):
            self.assertEqual({"volume", "name", "ready"}, set(self.bring_back(time)))
        self.assertIn(f"(with {OLD['version']})", self.said[-1])

    def test_an_earlier_moment_gets_the_migrations_it_lacks(self):
        self.state["pairs"]["a"] = NEW
        self.assertTrue(self.bring_back()["ready"])
        self.assertEqual({"0300.sql", "0301.sql"}, self.tables.had["restored"])
        self.assertEqual([NEW["version"], "", AFTER + ":00"], self.tables.brought["restored"]["0301.sql"])

    def test_only_with_room_for_the_database_and_for_a_new_copy_of_it(self):
        """--go-live ends with a whole copy, and a full disk stops the live database. When that one is lost, its place is enough."""
        size, free = 10 * restore.machine.GB, 24 * restore.machine.GB
        with mock.patch.object(restore, "_choose", lambda *_: ("local", {"size": size})), \
                mock.patch.object(restore.machine, "disk", lambda: (10 * size, free)):
            with self.assertRaisesRegex(Stop, "The database and a new copy of it need 25 GB of free room, and only 24 GB are free"):
                self.bring_back()
            free = 26 * restore.machine.GB
            self.assertTrue(self.bring_back()["ready"])
            self.alive, free = False, 14 * restore.machine.GB
            with self.assertRaisesRegex(Stop, "The database needs 15 GB of free room, and only 14 GB are free"):
                self.bring_back()
            free = 16 * restore.machine.GB
            self.assertTrue(self.bring_back()["ready"])

    def test_not_what_a_failed_one_way_upgrade_did(self):
        self.had_new(GONE)
        self.refused(f'questify restore "{BEFORE}"', f"questify upgrade {NEW['version']}")

    def test_a_new_machine_names_the_release_it_takes(self):
        self.had_new(GONE)
        del self.state["live"], self.state["pairs"]
        self.state["ready"], self.alive = OLD, False
        self.refused(f'questify restore "{BEFORE}"', f"git -C /opt/questify checkout {NEW['version']}", time="latest")

    def test_a_new_machine_first_reads_from_the_copies_who_was_erased_and_what_was_counted(self):
        """They lie beside the copies on the machine that is gone. The newest copy holds them, whatever moment is asked for."""
        del self.state["live"], self.state["pairs"]
        self.state["ready"], self.alive, did = OLD, False, []
        self.did.copies.kept.return_value = ""
        self.did.docker.inside.side_effect = lambda *words, **_: did.append(words) or "{}"

        def start(settings, state, moment, *words):
            did.append(restore.base.typed(moment) if moment else "latest")
            self.start(settings, state, moment, *words)

        def throw_away(_, state):
            did.append("thrown away")
            state["restored"] = None

        lists, counts = ("restored", "keeper", "lists"), ("restored", "keeper", "counts")
        with mock.patch.multiple(restore, _start_beside=start, _throw_away=throw_away):
            for time, wanted in (("latest", ["latest", lists, counts]),
                                 (AFTER, ["latest", lists, "thrown away", AFTER + ":00", counts])):
                with self.subTest(time):
                    did.clear()
                    self.assertTrue(self.bring_back(time)["ready"])
                    self.assertEqual(wanted, did)

    def test_the_version_before_only_with_data_it_can_read(self):
        with self.assertRaisesRegex(Stop, "knows no version before"):
            self.bring_back(version_before=True)
        self.had_new(GONE)
        self.state["pairs"]["a"], self.state["previous"] = NEW, {**OLD, "one_way": GONE}
        self.refused(f'questify restore "{BEFORE}" --version-before', "the same without --version-before", version_before=True)
        # The moment that was named: its tables have not had the change yet.
        self.tables.had["database"].remove("0301.sql")
        back = self.bring_back(BEFORE, version_before=True)
        self.assertEqual((True, OLD["version"]), (back["ready"], back["with"]["version"]))
        self.assertEqual({"0300.sql"}, self.tables.had["restored"])
        self.assertIn(f"(with {OLD['version']})", self.said[-1])


class GoLive(Machine):
    """The database that was brought back takes the place of the live one, or the old one is back."""

    def setUp(self):
        super().setUp()
        self.state["restored"] = {"volume": "questify_database-2", "name": "14:05", "ready": True}
        self.tables.copy()
        self.before = copy.deepcopy(self.state)

    def test_closes_the_door_erases_again_and_keeps_the_old_volume(self):
        restore.go_live(sure=True)
        order = [name for name, *_ in self.did.method_calls]
        for first, then in (("services.lead_to", "docker.remove"), ("docker.remove", "database.erase_again"),
                            ("database.erase_again", "database.make_it_live"), ("services.raise_all", "pairs.replace"),
                            ("pairs.replace", "copies.copy_now")):
            self.assertLess(order.index(first), order.index(then), f"{first} before {then}")
        self.assertEqual("questify_database-2", self.state["volume"])
        self.assertEqual(["questify_database-1"], [one["volume"] for one in self.state["old_volumes"]])
        self.assertNotIn("ready", self.state)
        self.did.docker.run.assert_not_called()

    def test_a_last_copy_that_does_not_work_takes_nothing_back(self):
        """There may be no room for it on a machine whose database was lost."""
        self.did.copies.copy_now.side_effect = Stop("Copying the database did not work")
        restore.go_live(sure=True)
        self.assertEqual(("questify_database-2", "a"), (self.state["volume"], self.state["live"]))
        said = "\n".join(self.said)
        self.assertRegex(said, "WARNING: Copying the database did not work\n.*questify backup now\nThe database of 14:05 is live")

    def test_brings_the_version_before_with_it(self):
        self.state["pairs"]["a"], self.state["previous"] = NEW, {**OLD, "one_way": GONE}
        self.state["restored"]["with"] = OLD
        with mock.patch.object(restore.base, "confirm") as asked:
            restore.go_live(sure=False)
        self.assertIn(f", and {OLD['version']} that of {NEW['version']}", asked.call_args[0][0])
        self.assertEqual((OLD["version"], "api:1", None),
                         (self.state["pairs"]["a"]["version"], self.state["tool"], self.state["previous"]))
        # Going back builds nothing, so a full disk does not stand in its way.
        self.assertFalse(self.did.install.checked_settings.call_args[1]["builds"])

    def test_an_interruption_in_the_middle_is_undone_and_called_by_its_name(self):
        """Ctrl-C, or the machine that is being switched off."""
        self.did.pairs.replace.side_effect = [KeyboardInterrupt(), None]
        with self.assertRaisesRegex(Stop, "^Stopped at the keyboard\\.\n.*still waits. The old one is live again"):
            restore.go_live(sure=True)
        self.assertEqual(("questify_database-1", self.before["restored"]), (self.state["volume"], self.state["restored"]))

    def test_puts_the_old_database_back_when_something_fails(self):
        self.did.pairs.replace.side_effect = [Stop("It broke"), None]
        with self.assertRaisesRegex(Stop, "It broke(.|\n)*still waits. The old one is live again"):
            restore.go_live(sure=True)
        self.assertEqual("questify_database-1", self.state["volume"])
        self.assertEqual(self.before["restored"], self.state["restored"])
        self.assertEqual(2, self.did.services.raise_all.call_count)
        self.did.docker.up.assert_called_with("keeper", wait=300)
        # A count on the old line of history says that this one is live again (`line_at`).
        order = [name for name, *_ in self.did.method_calls]
        self.assertGreater(len(order) - order[::-1].index("copies.send_if_possible"), order.index("pairs.replace"))
        self.assertEqual(OLD, self.did.pairs.replace.call_args[0][2])

    def test_after_a_disaster_it_waits_again_and_goes_live_when_the_trouble_is_mended(self):
        self.alive = False
        self.did.pairs.replace.side_effect = Stop("It broke")
        with self.assertRaisesRegex(Stop, "still waits. The door stays closed(.|\n)*questify restore --go-live"):
            restore.go_live(sure=True)
        self.assertEqual(self.before, self.state)
        self.did.docker.remove.assert_called_with("keeper", "database", "redis")
        self.did.pairs.replace.side_effect = self.replace
        restore.go_live(sure=True)
        self.assertEqual(("questify_database-2", "a", None), tuple(self.state[one] for one in ("volume", "live", "restored")))
        self.assertEqual(["docker", "volume", "rm", "questify_database-1"], self.did.docker.run.call_args[0][0])

    def test_asks_the_places_and_the_person_before_anything_changes(self):
        self.did.copies.newest.side_effect = Stop("The second place does not answer")
        with self.assertRaisesRegex(Stop, "does not answer"):
            restore.go_live(sure=True)
        self.assertEqual({"install_first": False}, self.did.copies.newest.call_args[1])
        self.did.copies.newest.side_effect = None
        with self.assertRaisesRegex(Stop, "--yes"), mock.patch("sys.stdin", mock.Mock(isatty=lambda: False)):
            restore.go_live(sure=False)
        # The live version is another one than when the database was made ready, and cannot work with its tables.
        self.had_new(GONE)
        self.tables.copy()
        with self.assertRaisesRegex(Stop, f"{OLD['version']} cannot work with this database"):
            restore.go_live(sure=True)
        self.assertEqual(self.before, self.state)
        self.did.services.lead_to.assert_not_called()

    def test_holds_the_invitations_that_had_not_left(self):
        self.tables.invitations = (2, 340)
        with mock.patch.object(restore.base, "confirm") as asked:
            restore.go_live(sure=False)
        self.assertIn("2 campaigns of invitations had not finished (340 messages)", asked.call_args[0][0])
        self.assertIn("cancel those that were sent before", "".join(self.said))
        self.assertEqual(["restored"], self.tables.held)

    def test_refuses_one_that_is_not_ready(self):
        self.state["restored"]["ready"] = False
        with self.assertRaisesRegex(Stop, "not ready"):
            restore.go_live(sure=True)
        self.state["restored"] = None
        with self.assertRaisesRegex(Stop, "No database is waiting"):
            restore.go_live(sure=True)
