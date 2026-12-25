"""The machine and the database: how memory is shared out, what a password becomes, what a migration may do."""
import base64
import hashlib
import hmac
import subprocess
import unittest
from unittest import mock

from kit import database, docker, machine
from kit.base import Stop

GB = 1024


class Memory(unittest.TestCase):
    def test_the_limits_fit_machines_of_every_size(self):
        before = None
        for total in (4 * GB, 8 * GB, 16 * GB, 32 * GB, 64 * GB):
            plan = machine.plan(20, total, 100 * 1024 * machine.MB)
            with self.subTest(total=total):
                # What the database takes for good, and what the programs need to run, leave room for the system.
                standing = plan["shared_buffers"] + plan["api"] + plan["web"] + plan["redis"] + plan["keeper"] + plan["monitoring"]
                self.assertLess(standing, total * 0.95)
                self.assertLess(plan["shared_buffers"], plan["database"] / 2)
                self.assertLess(plan["redis_data"], plan["redis"])
                # Even if every connection sorts something at once, the database stays inside its limit.
                self.assertLess(plan["shared_buffers"] + plan["max_connections"] * plan["work_mem"], plan["database"])
                if before:
                    self.assertTrue(all(plan[name] >= before[name] for name in plan if name != "min_wal_size"))
            before = plan

    def test_both_pairs_fit_into_the_connections_during_a_switch(self):
        for pool in (5, 20, 40):
            # Each API copy: its pool, 3 for the push messages, 4 for the photos (apps/api). Beside them jobs, keeper and a person.
            self.assertGreaterEqual(machine.plan(pool, 8 * GB, 10**11)["max_connections"], 2 * (pool + 3 + 4) + 10)

    def test_waiting_changes_never_fill_the_disk(self):
        for gigabytes in (20, 80, 500):
            plan = machine.plan(20, 8 * GB, gigabytes * machine.GB)
            self.assertLessEqual(plan["waiting_changes"] + plan["max_wal_size"], gigabytes * GB * 0.25)


class Names(unittest.TestCase):
    def check(self, leads_to, own):
        settings = mock.Mock(get=lambda name: "play.example.sa" if name == "WEB_HOST" else "")
        with mock.patch.multiple(machine, addresses=lambda: own, leads_to=lambda _: leads_to):
            [(verdict, sentence)] = machine._names(settings)
        self.assertNotIn("play.example.sa", sentence)
        return verdict, sentence

    def test_a_name_must_lead_here(self):
        here = {4: {"203.0.113.7"}, 6: set()}
        self.assertEqual("ok", self.check({"203.0.113.7"}, here)[0])
        self.assertIn("leads nowhere yet", self.check(set(), here)[1])
        self.assertIn("another machine", self.check({"203.0.113.8"}, here)[1])
        self.assertIn("take it out of your DNS", self.check({"203.0.113.7", "2001:db8::7"}, here)[1])
        # Behind the provider's translation the machine does not know its own address: nothing to compare with.
        self.assertEqual("ok", self.check({"203.0.113.7"}, {4: set(), 6: set()})[0])


class Programs(unittest.TestCase):
    """What the kit asks other programs, on a machine that may have too much to do to answer."""

    def check(self, says, docker_is_there=True):
        """What the check says about Docker and its parts. `says` gets a command and returns what it prints, or raises."""
        def run(command, **_):
            return subprocess.CompletedProcess(command, 0, says(command), "")

        with mock.patch.object(machine.subprocess, "run", run), \
                mock.patch.object(machine.shutil, "which", lambda name: name != "docker" or docker_is_there):
            return list(machine._programs(building=True))

    def test_names_what_is_missing_and_what_to_do(self):
        def without(*missing):
            def says(command):
                if command[1] in missing:
                    raise FileNotFoundError
                return "29.6.2"
            return says

        self.assertEqual([("ok", "Docker 29.6 with Compose 29.6")], self.check(without()))
        self.assertIn("docker-compose-v2", self.check(without("compose"))[0][1])
        self.assertIn("docker-buildx", self.check(without("buildx"))[0][1])
        self.assertIn("systemctl restart docker", self.check(without("version"))[0][1])
        self.assertIn("install -y docker.io", self.check(without("version"), docker_is_there=False)[0][1])

    def test_a_slow_answer_is_no_missing_program(self):
        """Seen on a machine with fifteen times the work it has processors for: Docker needed more than half a minute for its version."""
        def slow(command, **_):
            raise subprocess.TimeoutExpired(command, 1)

        with mock.patch.object(machine.subprocess, "run", slow):
            for asked in (lambda: list(machine._programs(building=True)), machine.has_ipv6):
                with self.assertRaisesRegex(Stop, "too much to do") as stopped:
                    asked()
                self.assertNotIn("apt-get", str(stopped.exception))


class Database(unittest.TestCase):
    def test_a_password_becomes_what_the_standard_says(self):
        """The example exchange of RFC 7677: whoever knows only the stored form can check the client's proof and answer it."""
        said = database.verifier("pencil", base64.b64decode("W22ZaJ0SNY7soEsUEjb6gQ=="))
        self.assertTrue(said.startswith("SCRAM-SHA-256$4096:W22ZaJ0SNY7soEsUEjb6gQ==$"))
        stored, server = (base64.b64decode(part) for part in said.rpartition("$")[2].split(":"))
        first, second = "rOprNGfwEbeRWgbNEkqO", "rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0"
        exchange = f"n=user,r={first},r={second},s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096,c=biws,r={second}".encode()
        proof = base64.b64decode("dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=")
        key = bytes(a ^ b for a, b in zip(proof, hmac.digest(stored, exchange, "sha256"), strict=True))
        self.assertEqual(stored, hashlib.sha256(key).digest())
        self.assertEqual("6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=", base64.b64encode(hmac.digest(server, exchange, "sha256")).decode())
        self.assertNotEqual(database.verifier("pencil"), database.verifier("pencil"))

    def migrate(self, answers):
        """Runs the migrations with these answers of the job; returns what was run."""
        ran = []

        def tool(*words, **_):
            ran.append(words[2:])
            answer = answers.pop(0) if answers else '{"ok": true}'
            if isinstance(answer, Exception):
                raise answer
            return answer
        with mock.patch.object(database.docker, "tool", tool), mock.patch.object(database.time, "sleep"), \
                mock.patch.object(database.base, "step"), \
                mock.patch.multiple(database, unreadable=lambda *_: None, _write_down=lambda *_: None):
            database.migrate(mock.Mock(), {"version": "release-20270105-1", "api": "api:1"})
        return ran

    def test_a_migration_that_met_live_traffic_is_run_again_and_no_other(self):
        clash, broken = docker.Failed("A migration failed", "", 75), docker.Failed("A migration failed", "", 1)
        self.assertEqual([(), (), ("--verify",), ("--media",), ("--media", "--verify")], self.migrate([clash]))
        for answers in ([broken], [clash] * 5):
            with self.subTest(answers), self.assertRaises(docker.Failed):
                self.migrate(answers)
        with self.assertRaisesRegex(Stop, "exactly the rights it should"):
            self.migrate(["", 'a line\n{"ok": false, "problems": ["may delete"]}'])
