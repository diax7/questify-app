"""The people: the accounts of the staff, erasing again after a restore, the recovery kit. Nobody's address may get into the log."""
import contextlib
import io
import os
import re
import shutil
import unittest
from unittest import mock

from kit import base, catalogue, database, docker, main, people
from kit.base import Stop

ANA, BADR, OWNER = (f"0190a1b2-0000-7000-8000-00000000000{n}" for n in (1, 2, 3))
SOMEONE = "someone@example.test"


def log():
    return base.read(f"{base.LOGS}/questify.log", "")


class Staff(unittest.TestCase):
    """`questify staff …` and `questify first-admin …`: the real words go to the API's own command."""

    def setUp(self):
        shutil.rmtree(base.LOGS, ignore_errors=True)
        base.save_state({"live": "a"})
        self.known, self.asked, self.answer = "", [], mock.Mock(returncode=0, stdout=f"Done for {SOMEONE}.\n", stderr="")
        for patch in (mock.patch.object(docker.subprocess, "run", self.run_it),
                      mock.patch.object(people, "_one_row", lambda *_: self.known)):
            patch.start()
            self.addCleanup(patch.stop)

    def run_it(self, command, **options):
        self.asked.append((command, options.get("input")))
        return self.answer

    def questify(self, *words):
        screen = io.StringIO()
        with contextlib.redirect_stdout(screen):
            code = main.main(list(words))
        return code, screen.getvalue()

    def test_hands_the_words_over_unseen_and_shows_the_answer(self):
        code, screen = self.questify("staff", "erase", SOMEONE, "--reason", "Asked in case 14")
        self.assertEqual(0, code)
        self.assertIn(f"Done for {SOMEONE}.", screen)
        command, given = self.asked[-1]
        self.assertEqual(["xargs", "-0", "node", "staff.cjs"], command[-4:])
        self.assertEqual(["erase", SOMEONE, "--reason", "Asked in case 14"], given.split("\0"))
        self.assertNotIn(SOMEONE, log())

    def test_shows_a_refusal_on_the_screen_only(self):
        self.answer = mock.Mock(returncode=123, stdout="", stderr=f"{SOMEONE} owns Event House; transfer the ownership first.")
        code, screen = self.questify("staff", "erase", SOMEONE, "--reason", "Asked")
        self.assertEqual(1, code)
        self.assertIn("owns Event House", screen)
        self.assertIn("STOPPED: That did not work", log())
        self.assertNotIn(SOMEONE, log())

    def test_makes_the_first_owner_in_two_steps(self):
        for known, wanted, said in (("", ["create", SOMEONE], "Open the link in that mail"),
                                    ("none false", None, "nobody has signed in with it yet"),
                                    ("none true", ["grant-admin", SOMEONE], "The staff console"),
                                    ("admin true", None, "a platform owner already")):
            with self.subTest(known), mock.patch.object(catalogue, "load", lambda: mock.Mock(get=lambda _: "443")):
                self.known, self.asked = known, []
                code, screen = self.questify("first-admin", SOMEONE.upper())
                self.assertEqual(0, code, screen)
                self.assertIn(said, screen)
                self.assertEqual(wanted, self.asked[-1][1].split("\0")[:2] if self.asked else None)
        self.assertNotIn(SOMEONE, log().lower())

    def test_leaves_erasing_again_to_the_restore(self):
        self.assertIn("does that by itself", self.questify("staff", "reapply-erasures", "x")[1])
        self.assertEqual([], self.asked)

    def test_lets_only_root_read_the_log(self):
        base.log("one line")
        self.assertEqual(0o600, os.stat(f"{base.LOGS}/questify.log").st_mode & 0o777)


class ErasedAgain(unittest.TestCase):
    """What a restore does with everybody who was erased after its moment."""

    def erase(self, answers, ids=(ANA, BADR, OWNER)):
        said, tool = [], mock.Mock(return_value="Erased again: 1; already deleted: 0; not in this database: 0.\n")
        with mock.patch.object(database, "sql", lambda text, *_, **__: next(answer for part, answer in answers if part in text)), \
                mock.patch.object(docker, "tool", tool), mock.patch.object(base, "say", said.append):
            database.erase_again(list(ids), mock.Mock(get=lambda _: "secret"), "restored", "api:1")
        # By the version whose tables these are, which need not be the live one's.
        self.assertLessEqual({call.kwargs["image"] for call in tool.call_args_list}, {"api:1"})
        return "\n".join(said), tool

    def test_tells_players_and_staff_apart(self):
        left = iter([OWNER])
        said, tool = self.erase([("SELECT id FROM staff_user WHERE id IN ('0190a1b2-0000-7000-8000-000000000001'", f"{BADR}\n{OWNER}\n"),
                                 ("count(*) FROM player", "0"), ("SELECT email", f"{SOMEONE}\nowner@example.test\n"),
                                 ("SELECT id", next(left))])
        players, staff = tool.call_args_list
        self.assertEqual(f"{ANA}\n", players.kwargs["stdin"])
        self.assertEqual(f"{SOMEONE}\nowner@example.test\n", staff.kwargs["stdin"])
        self.assertTrue(staff.kwargs["private"])
        self.assertIn("Staff: erased again: 1; already erased: 0.", said)
        self.assertRegex(said, f"WARNING: these accounts of the staff were erased, and are back: {OWNER}\\.")
        self.assertNotIn(SOMEONE, said)

    def test_never_lets_a_player_through(self):
        with self.assertRaisesRegex(Stop, "1 erased players are still in the database"):
            self.erase([("staff_user", ""), ("count(*) FROM player", "1")], ids=[ANA])

    def test_says_so_when_there_is_nobody(self):
        said, tool = self.erase([], ids=[])
        self.assertIn("Nobody was erased", said)
        tool.assert_not_called()


class RecoveryKit(unittest.TestCase):
    def setUp(self):
        for folder in (base.ETC, base.STATE):
            shutil.rmtree(folder, ignore_errors=True)
        self.addCleanup(shutil.rmtree, base.ETC, True)
        self.file = f"{base.ROOT}/kit.locked"
        self.addCleanup(lambda: os.path.exists(self.file) and os.unlink(self.file))

    def test_brings_every_setting_secret_and_key_to_a_new_machine(self):
        wanted = {"settings.env": "WEB_HOST=play.example.test\n", "secrets.env": "AUTH_SECRET=a-secret\n", "keys/apns.p8": "a key\n"}
        base.folder(base.KEYS)
        for name, text in wanted.items():
            base.write(f"{base.ETC}/{name}", text)
        screen = io.StringIO()
        with contextlib.redirect_stdout(screen):
            people.recovery_kit(self.file)
        passphrase = re.search(r"Passphrase:  (\S+)", screen.getvalue())[1]
        self.assertNotIn(passphrase, log())
        self.assertNotIn("a-secret", base.read(self.file))
        with self.assertRaisesRegex(Stop, "on a new machine only"):
            people.open_recovery_kit(self.file, lambda _: passphrase)
        shutil.rmtree(base.ETC)
        with self.assertRaisesRegex(Stop, "does not open this file"):
            people.open_recovery_kit(self.file, lambda _: "wrong")
        with contextlib.redirect_stdout(screen):
            people.open_recovery_kit(self.file, lambda _: f"{passphrase}\n")
        for name, text in wanted.items():
            self.assertEqual(text, base.read(f"{base.ETC}/{name}"))
            self.assertEqual(0o600, os.stat(f"{base.ETC}/{name}").st_mode & 0o777)
