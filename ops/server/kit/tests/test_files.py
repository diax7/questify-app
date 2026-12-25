"""The files on the machine: written whole or not at all, settings added and never touched, secrets made once."""
import os
import unittest
from unittest import mock

from kit import base, catalogue, files, install, main, people, versions
from kit.base import Stop
from kit.tests import FOLDER


class Written(unittest.TestCase):
    def test_a_file_is_whole_private_and_left_alone_when_nothing_changed(self):
        path = f"{FOLDER}/one"
        self.assertTrue(base.write(path, "first"))
        self.assertEqual(0o600, os.stat(path).st_mode & 0o777)
        number = os.stat(path).st_ino
        self.assertFalse(base.write(path, "first"))
        self.assertEqual(number, os.stat(path).st_ino)
        with mock.patch.object(base.os, "fsync", side_effect=OSError("the disk is full")), self.assertRaises(OSError):
            base.write(path, "second")
        self.assertEqual("first", base.read(path))

    def test_a_settings_file_is_read_as_people_write_it(self):
        path = f"{FOLDER}/settings"
        base.write(path, "# a comment\n\nA_NAME = value=with=signs \nQUOTED=\"two words\"\nEMPTY=\nnot a setting\nA_NAME=again\n")
        values, problems = base.read_settings_file(path)
        self.assertEqual({"A_NAME": "again", "QUOTED": "two words", "EMPTY": ""}, values)
        self.assertEqual([f"line 6 of {path} is not NAME=value", f"A_NAME is written twice in {path}"], problems)

    def test_a_template_with_an_unknown_place_stops(self):
        self.assertEqual("port 443", files.fill("port @PORT@", {"PORT": 443}, "a file"))
        with self.assertRaisesRegex(Stop, "asks for OTHER"):
            files.fill("@OTHER@", {"PORT": 443}, "a file")

    def test_a_full_log_makes_room_and_only_root_reads_it(self):
        with mock.patch.object(base, "LOGS", f"{FOLDER}/log"):
            for text in ("the first", "the second", "the third"):
                base.log(text, limit=20)
            here, before = (f"{FOLDER}/log/questify.log{end}" for end in ("", ".1"))
            self.assertEqual(["the third"], [line.partition(" ")[2] for line in base.read(here).splitlines()])
            self.assertIn("the second", base.read(before))
            self.assertEqual({0o600}, {os.stat(path).st_mode & 0o777 for path in (here, before)})

    def test_whoever_is_erased_stays_on_the_list_longer_than_any_copy_lives(self):
        for local, full, days in ((30, 1, 31), (30, 7, 37), (7, 7, 37), (60, 1, 61)):
            with self.subTest(local=local, full=full):
                self.assertEqual(days, files._oldest_copy({"BACKUP_LOCAL_DAYS": str(local), "BACKUP_FULL_DAYS": str(full)}))

    def test_one_command_at_a_time(self):
        with base.only_one("upgrade"), self.assertRaisesRegex(Stop, r"still working \(upgrade, since"), base.only_one("restore"):
            self.fail("two at once")


class SettingsFile(unittest.TestCase):
    def setUp(self):
        for path in (catalogue.SETTINGS, catalogue.SECRETS):
            if os.path.exists(path):
                os.unlink(path)

    def test_is_made_with_every_name_and_later_gets_only_new_ones(self):
        self.assertEqual("made", catalogue.write_settings_file())
        made = base.read(catalogue.SETTINGS)
        names = [one["name"] for one in catalogue.catalogue()["settings"] if one["from"] == "person"]
        self.assertEqual(set(names), set(base.read_settings_file(catalogue.SETTINGS)[0]))
        self.assertIsNone(catalogue.write_settings_file())
        kept = made.replace(f"\n{names[0]}=", f"\n{names[0]}=play.example.sa").replace(f"\n{names[-1]}=", "\n# taken out")
        base.write(catalogue.SETTINGS, kept)
        self.assertEqual("added", catalogue.write_settings_file())
        now = base.read(catalogue.SETTINGS)
        self.assertTrue(now.startswith(kept.rstrip("\n")))
        self.assertEqual(1, now.count(f"\n{names[-1]}="))

    def test_secrets_are_made_once_and_a_lost_one_is_never_made_anew(self):
        """Another one beside the old data would open none of it. A later version may ask for one more; an old one never comes twice."""
        names, made = catalogue.make_secrets(lambda password: f"hash of {password}", [])
        self.assertEqual(sorted(made), names)
        kept, _ = base.read_settings_file(catalogue.SECRETS)
        self.assertEqual(0o600, os.stat(catalogue.SECRETS).st_mode & 0o777)
        self.assertEqual(f"hash of {kept['METRICS_PASSWORD']}", kept["METRICS_PASSWORD_HASH"])
        random = [value for name, value in kept.items() if name != "METRICS_PASSWORD_HASH"]
        self.assertEqual(len(random), len(set(random)))
        self.assertGreaterEqual(min(map(len, random)), 48)
        self.assertEqual((names, []), catalogue.make_secrets(None, names))

        # AUTH_SECRET is not there: was it lost, or is it new in this version?
        base.write(catalogue.SECRETS, "".join(f"{name}={value}\n" for name, value in kept.items() if name != "AUTH_SECRET"))
        for had in (names, None):
            with self.assertRaisesRegex(Stop, "lacks AUTH_SECRET"):
                catalogue.make_secrets(None, had)
        self.assertEqual((names, ["AUTH_SECRET"]), catalogue.make_secrets(None, [one for one in names if one != "AUTH_SECRET"]))
        now, _ = base.read_settings_file(catalogue.SECRETS)
        self.assertNotEqual(kept.pop("AUTH_SECRET"), now.pop("AUTH_SECRET"))
        self.assertEqual(kept, now)

    def test_a_new_machine_names_a_secret_that_its_recovery_kit_did_not_hold(self):
        catalogue.write_settings_file()
        said = []
        with mock.patch.object(base, "say", said.append), mock.patch.object(base, "save_state"), \
                mock.patch.object(install.services, "hash_password", lambda password: f"hash of {password}"):
            install.make_secrets({}, new_machine=True)
            self.assertEqual([], said)
            kept, _ = base.read_settings_file(catalogue.SECRETS)
            base.write(catalogue.SECRETS, "".join(f"{name}={value}\n" for name, value in kept.items() if name != "AUTH_SECRET"))
            install.make_secrets({}, new_machine=True)
        self.assertRegex("".join(said), r"had no AUTH_SECRET, so it was made new(.|\n)*open your newest kit")

    def test_the_recovery_kit_brings_them_back_and_opens_for_its_passphrase_only(self):
        base.write(catalogue.SETTINGS, "WEB_HOST=play.example.sa\n")
        base.write(catalogue.SECRETS, "AUTH_SECRET=made up\n")
        base.write(f"{base.folder(base.KEYS)}/apns.p8", "a key file\n")
        path, shown = f"{FOLDER}/kit.enc", []
        with mock.patch.object(base, "say"), mock.patch("builtins.print", lambda text, **_: shown.append(text)):
            people.recovery_kit(path)
            with self.assertRaisesRegex(Stop, "exists already"):
                people.recovery_kit(path)
            with self.assertRaisesRegex(Stop, "on a new machine only"):
                people.open_recovery_kit(path, lambda _: "")
            for name in (catalogue.SETTINGS, catalogue.SECRETS, f"{base.KEYS}/apns.p8"):
                os.unlink(name)
            with self.assertRaisesRegex(Stop, "does not open this file"):
                people.open_recovery_kit(path, lambda _: "wrong")
            people.open_recovery_kit(path, lambda _: shown[0].split()[1])
        self.assertNotIn("play.example.sa", base.read(path))
        self.assertEqual("AUTH_SECRET=made up\n", base.read(catalogue.SECRETS))
        self.assertEqual("a key file\n", base.read(f"{base.KEYS}/apns.p8"))
        self.assertEqual(0o600, os.stat(catalogue.SECRETS).st_mode & 0o777)


class Releases(unittest.TestCase):
    def test_are_ordered_by_day_and_then_by_number(self):
        names = ["release-20270105-10", "release-20270104-11", "release-20270105-9"]
        self.assertEqual([names[1], names[2], names[0]], sorted(names, key=versions.age))

    def test_a_tag_that_moved_is_refused(self):
        base.folder(f"{base.RELEASES}/release-20270105-1")
        base.write(f"{base.RELEASES}/release-20270105-1/release.json", '{"version": "release-20270105-1", "commit": "c0ffee"}')
        self.assertTrue(versions.take_out("/nowhere", "release-20270105-1", "c0ffee").endswith("/release-20270105-1"))
        with self.assertRaisesRegex(Stop, "A release tag must never move"):
            versions.take_out("/nowhere", "release-20270105-1", "badc0de")


class Words(unittest.TestCase):
    def test_a_word_that_is_not_there_shows_the_list(self):
        for typed in (["remove"], ["upgrade"], ["backup", "later"], ["restore", "--from", "moon"]):
            with self.subTest(typed), self.assertRaisesRegex(Stop, "questify restore <time"):
                main._words().parse_args(typed)

    def test_the_forms_people_type(self):
        words = main._words().parse_args(["restore", "2027-01-15", "14:05", "--from", "second"])
        self.assertEqual((["2027-01-15", "14:05"], "second", False), (words.time, words.place, words.go_live))
        self.assertTrue(main._words().parse_args(["upgrade", "release-20270105-1", "--one-way"]).one_way)
