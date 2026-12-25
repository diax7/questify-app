"""The keeper: up to which moment does a place hold every change (ops/server/database/follow.awk), and when is a place left out."""
import os
import re
import subprocess
import tempfile
import unittest

from kit.base import KIT

LINE = "00000001"


def file(number, line=LINE):
    """The name PostgreSQL gives its change file with this number: 256 of them to a folder."""
    return f"{line}{number // 256:08X}{number % 256:08X}"


def stored(number):
    """The name a place gives it."""
    return f"{file(number)}-{'0' * 40}.zst"


class Follow(unittest.TestCase):
    def follow(self, wanted, held, marks, sent, beside=""):
        """`held` lies in the place, `marks` are {time: file}, `sent` is the last file PostgreSQL has let go of."""
        listing = beside + "".join(f"{stored(one)}\n" for one in held if file(one)[:16] == file(wanted)[:16])
        with tempfile.NamedTemporaryFile("w", encoding="utf-8") as book:
            book.write("".join(f"{at} {name}\n" for at, name in marks.items()))
            book.flush()
            said = subprocess.run(["awk", "-v", f"wanted={file(wanted)}", "-v", f"sent={sent}", "-f", f"{KIT}/database/follow.awk", "-",
                                   "marks=1", book.name], input=listing, capture_output=True, text=True, check=True).stdout.split()
        return [said[0], int(said[1]), said[2]]

    def test_goes_on_as_long_as_no_file_is_missing(self):
        marks = {100: file(80), 160: file(82), 220: file(83)}
        self.assertEqual([file(84), 220, "0"], self.follow(80, range(80, 84), marks, file(83)))
        # The newest one is still on its way.
        self.assertEqual([file(83), 160, "0"], self.follow(80, range(80, 83), marks, file(82)))
        self.assertEqual([file(83), 160, "0"], self.follow(83, [], marks, file(82)))
        self.assertEqual([file(83), 160, "0"], self.follow(83, [], marks, ""))

    def test_stops_before_a_hole_although_newer_files_are_there(self):
        """PostgreSQL let go of 82 and the place does not have it: it will never come. (These names end in digits, letters and in 5E4, which
        must not be read as numbers.)"""
        for hole in (82, 0x5E, 0x1E4, 0x5E40):
            held = [hole - 1, hole + 1, hole + 2]
            marks = {100: file(hole - 1), 160: file(hole), 220: file(hole + 2)}
            with self.subTest(file(hole)):
                self.assertEqual([file(hole), 100, file(hole)], self.follow(hole - 1, held, marks, file(hole)))
                self.assertEqual([file(hole), 100, file(hole)], self.follow(hole - 1, held, marks, f"{file(hole + 2)}.00000028.backup"))
                self.assertEqual([file(hole), 100, "0"], self.follow(hole - 1, held, marks, file(hole - 1)))

    def test_the_note_a_copy_leaves_is_not_the_file_it_is_named_after(self):
        """Every copy leaves "<file>.<8 digits>.backup" beside the file it began in."""
        note = f"{file(82)}.00000028.backup\n"
        self.assertEqual([file(82), 100, file(82)], self.follow(81, [81, 83], {100: file(81), 160: file(82)}, file(83), beside=note))

    def test_goes_from_one_folder_to_the_next(self):
        """What the next folder holds is seen at the next look; until then nothing is called missing."""
        marks = {100: file(511), 160: file(512)}
        self.assertEqual([file(512), 100, "0"], self.follow(510, range(510, 514), marks, file(513)))
        self.assertEqual([file(514), 160, "0"], self.follow(512, range(510, 514), marks, file(513)))
        self.assertEqual("0000000100000FFF000000FF", file(0xFFFFF))
        self.assertEqual("000000010000100000000000", self.follow(0xFFFFF, [0xFFFFF], {}, "")[0])

    def test_leaves_other_lines_of_history_alone(self):
        """A database that was brought back has a line of its own; the marks and files of the one that was given up prove nothing for it."""
        marks = {100: file(80), 160: file(85, "00000003"), 220: file(82)}
        self.assertEqual([file(83), 220, "0"], self.follow(80, [80, 81, 82], marks, file(99, "00000003")))
        self.assertEqual([file(83), 0, "0"], self.follow(80, [80, 81, 82], {160: file(70, "00000003")}, ""))


class AtWork(unittest.TestCase):
    """The keeper's own functions, with a pretended database and pretended places. `SILENT` says which of them answers nothing (`empty`: the
    second one is a new bucket), `CAME_BACK` how many players a copy holds that was brought back; the live database has five. A whole copy
    needs 3000 of the disk's blocks; FREE are free, and AFTER are when the old copies are gone."""

    PRETENDED = {
        "psql": f"""case $SILENT:$* in
            database:*) exit 2 ;;
            *pg_switch_wal*) echo; echo {file(80)} ;;
            *last_archived_wal*) echo {file(80)} ;;
            *pg_current_wal_lsn*) echo 1 ;;
            *pg_is_in_recovery*) echo f ;;
            *pg_database_size*) echo 3000 ;;
            *scratch/socket*counts.sql) echo "{{\\"player\\": $CAME_BACK}}" ;;
            *counts.sql) echo '{{"player": 5}}' ;;
            esac""",
        "pg_ctl": "",
        "df": 'echo; if [ -e "${0%/*}/expired" ]; then echo "disk 9 9 $AFTER"; else echo "disk 9 9 ${FREE:-9999}"; fi',
        "pgbackrest": f"""case $SILENT:$* in
            *expire) touch "${{0%/*}}/expired" ;;
            empty:*--repo=2*backup) touch "${{0%/*}}/copied" ;;
            empty:*--repo=2*info) [ -e "${{0%/*}}/copied" ] && SILENT= "$0" info || echo '[{{"backup": []}}]' ;;
            second:*--repo=2*backup) echo "HTTP request failed with 403"; exit 1 ;;
            second:*--repo=2* | questions:*repo-ls*) exit 1 ;;
            *info*) echo '[{{"archive": [{{"id": "17-1"}}], "backup": [{{"archive": {{"stop": "{file(80)}"}}}}]}}]' ;;
            *{file(80)[:16]}) echo {stored(80)} ;;
            *17-1) echo {file(80)[:16]}; echo 00000002.history ;;
            esac""",
        "pgbackrest-push": '[ "$SILENT" != push ] || exit 1; echo "= given ${1##*/}"',
    }
    # `show` prints how often the second place was silent, and whether it is left out. The lists and the page of numbers are not asked here.
    AROUND = """mkdir -p "$NOTES" "$SCRATCH"
note copy.2 5
note counts "$(now)"
write_erased() { :; }
write_page() { :; }
show() { echo "= $(noted silent.2) $([ ! -e "$NOTES/away.2" ] || echo away)"; }
"""

    def keeper(self, steps):
        """What `show` printed, and all the keeper said."""
        with tempfile.TemporaryDirectory() as folder:
            for name, does in self.PRETENDED.items():
                with open(f"{folder}/{name}", "w", encoding="utf-8") as program:
                    program.write(f"#!/bin/sh\n{does}\n")
                os.chmod(program.name, 0o755)
            with open(f"{KIT}/database/keeper", encoding="utf-8") as script:
                functions = script.read().partition('\nmkdir -p "$NOTES"')[0]
            for real, here in (("/backups", folder), ("/run/keeper", folder), ("/scratch", f"{folder}/scratch"),
                               ("/usr/local/share/questify", f"{KIT}/database")):
                functions = functions.replace(real, here)
            around = {"PATH": f"{folder}:{os.environ['PATH']}", "SECOND_PLACE": "on", "SILENT": ""}
            said = subprocess.run(["sh"], input=f"{functions}\n{self.AROUND}{steps}\n", env=around, capture_output=True, text=True,
                                  check=True, timeout=600).stdout
        return [line[2:].split() for line in said.splitlines() if line.startswith("= ")], said

    def test_a_place_that_is_silent_three_times_is_left_out_until_it_answers(self):
        shown, _ = self.keeper("export SILENT=second; round; round; show; round; show; export SILENT=; round; show")
        self.assertEqual([["2"], ["3", "away"], ["0"]], shown)

    def test_but_not_while_a_copy_goes_there(self):
        """The copy waits at its end for the changes made meanwhile, and would fail without them, every time."""
        shown, _ = self.keeper("export SILENT=second; copy_to 2 >$DOING; round; round; round; show; copy_to 1 >$DOING; round; show")
        self.assertEqual([["3"], ["4", "away"]], shown)

    def test_the_weekly_test_compares_what_came_back_with_what_was_counted(self):
        for came_back, verdict in ((5, "test PASSED"), (4, "rows of the second place differ: questify.player: 4, expected 5 to 5")):
            with self.subTest(came_back=came_back):
                shown, said = self.keeper(f'export CAME_BACK={came_back}; sleep() {{ :; }}; run_test; echo "= $(noted test.ok)"')
                self.assertIn(verdict, said)
                self.assertEqual([[str(int(came_back == 5))]], shown)

    def test_a_place_gets_the_history_it_lacks_before_its_copy(self):
        """PostgreSQL sends such a file once: never to a place that was away on that day, or came later."""
        steps = 'PGDATA=$SCRATCH; mkdir "$PGDATA/pg_wal"; touch "$PGDATA/pg_wal/00000002.history" "$PGDATA/pg_wal/00000004.history"; '
        shown, said = self.keeper(steps + 'backup_to 2; echo "= $(noted stop.2)"')
        self.assertEqual([["given", "00000004.history"], [file(80)]], shown)
        self.assertLess(said.index("given"), said.index("has a new copy"))
        shown, said = self.keeper(steps + 'export SILENT=push; backup_to 2; echo "= $(noted copy.2)"')
        self.assertEqual([["5"]], shown)
        self.assertIn("the copy to the second place FAILED", said)

    def test_a_place_too_slow_to_say_what_it_holds_gets_its_copy(self):
        steps = 'PGDATA=$SCRATCH; mkdir "$PGDATA/pg_wal"; touch "$PGDATA/pg_wal/00000004.history"; note archive.2 17-1; '
        shown, said = self.keeper(steps + 'export SILENT=questions; backup_to 2; echo "= $(noted stop.2)"')
        self.assertEqual([[file(80)]], shown)
        self.assertLess(said.index("does not say what it holds"), said.index("has a new copy"))

    def test_a_place_that_refuses_the_copy_says_why_in_pgbackrests_words(self):
        shown, said = self.keeper('PGDATA=$SCRATCH; export SILENT=second; backup_to 2; echo "= $(noted copy.2)"')
        self.assertEqual([["5"]], shown)
        self.assertLess(said.index("HTTP request failed with 403"), said.index("the copy to the second place FAILED"))

    def test_a_new_bucket_gets_its_copy_although_the_notes_know_of_one(self):
        """The notes were made about the bucket before it."""
        steps = "PGDATA=$SCRATCH; alone mark; backup_every full; echo = asked; export SILENT=%s; backup_every needed; backup_every needed"
        for silent, copied in (("", []), ("empty", ["copying the database to the second place (full)"])):
            with self.subTest(silent):
                _, said = self.keeper(steps % silent)
                self.assertEqual(copied, re.findall("copying the database .*", said.partition("= asked")[2]))

    def test_a_whole_database_is_only_written_where_it_fits(self):
        """A full disk would stop the live one. Copies that are too old make room first, and the second place is elsewhere."""
        steps = 'PGDATA=$SCRATCH; alone mark; export FREE=2999 AFTER=%s; %s; echo "= $? $(noted copy.1)"'
        shown, said = self.keeper(steps % (3000, "backup_to 1; [ $(noted copy.1) -gt 0 ]; echo = $?; note copy.1 0"))
        self.assertEqual([["0"], ["0", "0"]], shown)
        self.assertIn("the local place has a new copy", said)
        for does, code, copies in (("backup_to 1", "1", []), ("backup_every needed", "1", ["second"]),
                                   ('note version.1 "$(version)"; backup_to 1 incr', "0", ["local"])):
            with self.subTest(does):
                shown, said = self.keeper(steps % (2999, does))
                self.assertEqual(code, shown[0][0])
                self.assertEqual(copies, re.findall("the (.*) place has a new copy", said))
                self.assertEqual("local" not in copies, "a whole copy on this machine may take 1 GB, and only 0 GB are free" in said)
        shown, said = self.keeper(steps % (2999, "export CAME_BACK=5; sleep() { :; }; run_test"))
        self.assertEqual("1", shown[0][0])
        for place in ("local", "second"):
            self.assertIn(f"test: bringing the {place} place back may take 1 GB, and only 0 GB are free", said)
        self.assertNotIn("tables came back", said)

    def test_a_silent_database_is_not_the_places_fault(self):
        shown, said = self.keeper("round; export SILENT=database; round; round; round; show")
        self.assertEqual([["0"]], shown)
        self.assertEqual(3, said.count("the database does not answer"))


class Functions(unittest.TestCase):
    def test_none_that_sets_a_variable_shares_the_shell_of_whoever_calls_it(self):
        """A shell knows no variables of one function: what one in `{ }` sets, it sets for its callers too. Nobody calls `run`."""
        with open(f"{KIT}/database/keeper", encoding="utf-8") as script:
            text = script.read()
        bodies = re.findall(r"^(\w+)\(\) \{ (.*) \}$", text, re.M) + re.findall(r"^(\w+)\(\) \{\n(.*?)^\}$", text, re.M | re.S)
        sets = r"(?:^|[;{(|&]|\bthen|\bdo)\s*[a-z_]+=(?!=)|\bfor [a-z_]+ in\b|\bread -r\b"
        self.assertEqual(["run"], [name for name, body in bodies if re.search(sets, re.sub(r"'[^']*'", "", body), re.M)])


class InTheImage(unittest.TestCase):
    def test_every_program_and_helper_the_scripts_call_is_there(self):
        with open(f"{KIT}/database/Dockerfile", encoding="utf-8") as recipe:
            copied = {os.path.basename(word) for line in recipe if line.startswith("COPY") for word in line.split()}
        here = {name for name in os.listdir(f"{KIT}/database") if name.endswith((".sql", ".awk")) or "." not in name} - {"Dockerfile"}
        self.assertEqual(set(), here - copied)
