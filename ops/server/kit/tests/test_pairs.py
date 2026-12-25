"""The switch from one pair to the other, and above all the way back."""
import unittest
from unittest import mock

from kit import catalogue, docker, pairs
from kit.base import Stop

GOOD = {"/readyz": '{"status":"ok"}', "/healthz": '{"release":"c0ffee"}', "/v1/cities": "{}", "/en/sign-in": "<html>", "/v1/config": "{}"}


class World:
    """Docker, the door and the clock, all made up. `events` is what the kit did, in order."""

    def __init__(self, live="a"):
        self.events, self.led, self.seconds = [], live, 0
        self.answers, self.unhealthy, self.visits, self.log, self.restarts = dict(GOOD), False, [], (0, 0), 0

    def up(self, *names, **_):
        self.events.append(f"up {names[0][-1]}")
        if self.unhealthy:
            raise docker.Failed("Starting api-b and web-b failed", "", 1)

    def remove(self, *names):
        self.events.append(f"remove {names[0][-1]}")

    def lead_to(self, pair):
        self.led = pair
        self.events.append(f"lead {pair}")

    def visit(self, _settings, **_):
        """The first visits are made before the switch; after it, one answer of `visits` for each look."""
        if self.led != "b" or not self.visits:
            return []
        found = self.visits.pop(0)
        if isinstance(found, BaseException):
            raise found
        return found

    def container(self, _name):
        return {"RestartCount": self.restarts, "State": {"Status": "running"}, "NetworkSettings": {"Networks": {}}}

    def fetch(self, _pair, _part, path, host=None):
        del host
        return self.answers[path]

    def clock(self):
        self.seconds += 1
        return self.seconds


class Switch(unittest.TestCase):
    def replace(self, world, live="a"):
        state = {"live": live, "pairs": {live: {"version": "old", "commit": "f00", "api": "api:old", "web": "web:old"}}} if live else {}
        settings = catalogue.Settings({"settings": [], "features": [], "never": {}})
        settings.values = {"WEB_HOST": "a.sa", "CONSOLE_HOST": "b.sa", "API_HOST": "c.sa", "HTTPS_PORT": "443"}
        log = mock.Mock(look=lambda: world.log)
        with mock.patch.multiple(pairs.docker, up=world.up, remove=world.remove, container=world.container, tail=lambda *_: "",
                                 inside=lambda *_, **__: ""), \
                mock.patch.multiple(pairs.services, lead_to=world.lead_to, live_pair=lambda: world.led), \
                mock.patch.multiple(pairs.door, visit=world.visit, AccessLog=lambda _: log, wait_until_it_answers=lambda *_: []), \
                mock.patch.multiple(pairs.files, write_compose_env=mock.DEFAULT), \
                mock.patch.multiple(pairs.time, sleep=mock.DEFAULT, monotonic=world.clock), \
                mock.patch.multiple(pairs, _fetch=world.fetch, fingerprint=lambda _: "same"), \
                mock.patch.multiple(pairs.base, save_state=mock.DEFAULT, say=mock.DEFAULT, step=mock.DEFAULT):
            try:
                pairs.replace(settings, state, {"version": "new", "commit": "c0ffee", "api": "api:new", "web": "web:new"}, watch_seconds=20)
                return state, None
            except pairs.WentBack as back:
                return state, str(back)

    def stays_on_a(self, world, *words, moved):
        """The visitors are with the old pair, the new one is gone, and the sentence says why."""
        state, why = self.replace(world)
        self.assertIsNotNone(why)
        for word in words:
            self.assertIn(word, why)
        self.assertEqual("a", world.led)
        self.assertEqual("a", state["live"])
        self.assertEqual(["a"], list(state["pairs"]))
        self.assertEqual("remove b", world.events[-1])
        self.assertNotIn("remove a", world.events)
        self.assertEqual(moved, "lead b" in world.events)

    def test_a_good_version_takes_over_and_the_old_pair_is_stopped_last(self):
        world = World()
        state, why = self.replace(world)
        self.assertIsNone(why)
        self.assertEqual(["remove b", "up b", "lead b", "remove a"], world.events)
        self.assertEqual("b", state["live"])
        self.assertEqual({"b": {"version": "new", "commit": "c0ffee", "api": "api:new", "web": "web:new"}}, state["pairs"])

    def test_a_version_that_never_gets_healthy_meets_no_visitor(self):
        world = World()
        world.unhealthy = True
        self.stays_on_a(world, "Starting api-b and web-b failed", "runs as it did before", moved=False)

    def test_an_image_of_another_commit_meets_no_visitor(self):
        world = World()
        world.answers["/healthz"] = '{"release":"another"}'
        self.stays_on_a(world, "the API is the right version", moved=False)

    def test_a_page_that_fails_three_times_in_a_row_brings_the_old_pair_back(self):
        world = World()
        world.visits = [[], *[[("the website", "answered 500")]] * 3]
        self.stays_on_a(world, "the website answered 500, three times in a row", moved=True)

    def test_a_page_that_fails_once_does_not(self):
        world = World()
        world.visits = [[], [("the website", "answered 500")], [], [("the website", "answered 500")], []]
        self.assertIsNone(self.replace(world)[1])

    def test_failures_among_the_visitors_bring_the_old_pair_back(self):
        world = World()
        world.log = (400, 60)
        self.stays_on_a(world, "answers to visitors were failures", moved=True)

    def test_an_app_that_ends_by_itself_brings_the_old_pair_back(self):
        world = World()
        world.restarts = 1
        self.stays_on_a(world, "api-b ended by itself", moved=True)

    def test_the_keyboard_brings_the_old_pair_back(self):
        world = World()
        world.visits = [KeyboardInterrupt()]
        self.stays_on_a(world, "Stopped at the keyboard", moved=True)

    def test_a_first_installation_that_fails_leaves_the_door_closed(self):
        world = World(live=None)
        world.unhealthy = True
        state, why = self.replace(world, live=None)
        self.assertIn("Nothing is live yet", why)
        self.assertEqual(["remove a", "up a", "lead None", "remove a"], world.events)
        self.assertEqual({}, state["pairs"])

    def test_what_failed_before_is_not_the_new_pairs_fault(self):
        settings = catalogue.Settings({"settings": [], "features": [], "never": {}})
        no_name = [("the staff console", "has no certificate")]
        with mock.patch.multiple(pairs.door, visit=lambda *_: no_name, AccessLog=lambda _: mock.Mock(look=lambda: (0, 0))), \
                mock.patch.object(pairs, "_restarts", lambda _: []), \
                mock.patch.multiple(pairs.time, sleep=mock.DEFAULT, monotonic=World().clock):
            self.assertIsNone(pairs.watch(settings, "b", 20, already=["the staff console"]))
            self.assertIn("has no certificate, three times", pairs.watch(settings, "b", 20))


class InHand(unittest.TestCase):
    TABLE = """  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 00000000:0BB8 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 1 1 0 100 0 0 10 0
   1: 0502000A:0BB8 0302000A:D431 01 00000000:00000000 00:00000000 00000000  1000        0 2 1 0 20 4 30 10 -1
   2: 0502000A:0BB8 0302000A:D432 06 00000000:00000000 00:00000000 00000000  1000        0 3 1 0 20 4 30 10 -1
   3: 0502000A:0BB8 0402000A:D433 01 00000000:00000000 00:00000000 00000000  1000        0 4 1 0 20 4 30 10 -1
   4: 0502000A:A001 0302000A:0BB8 01 00000000:00000000 00:00000000 00000000  1000        0 5 1 0 20 4 30 10 -1
   0: 0000000000000000FFFF00000100007F:0BB8 0000000000000000FFFF00000100007F:9000 01 00000000:00000000 00:0 0 1000 0 6
"""

    def test_counts_open_connections_from_the_door_only(self):
        """Line 1 is the door's. Listening, closing, the pair's own website, what it opened itself and its health check do not count."""
        website = {"NetworkSettings": {"Networks": {"inside": {"IPAddress": "10.0.2.4"}}}}
        with mock.patch.multiple(pairs.docker, container=lambda _: website,
                                 inside=lambda name, *_, **__: self.TABLE if name == "api-a" else ""):
            self.assertEqual(1, pairs._in_hand("a"))

    def test_a_container_that_does_not_answer_holds_nobody_up(self):
        with mock.patch.multiple(pairs.docker, container=lambda _: None, inside=mock.Mock(side_effect=Stop("gone"))):
            self.assertEqual(0, pairs._in_hand("a"))


if __name__ == "__main__":
    unittest.main()
