"""The two ends of `IMAGES=pull`: what the workflow pushes and signs is what a server asks for and accepts, and nothing else is."""
import contextlib
import io
import json
import re
import unittest
from unittest import mock

from kit import publish, versions
from kit.base import Stop

RELEASE = {"version": "release-20270105-1", "commit": "c0ffee", "database": "d" * 16, "monitoring": "m" * 16}
ACTIONS = "https://github.com/diax7/questify-app/.github/workflows/"


class Registry:
    """A registry with its signatures, that Docker and Cosign (both pretended here) talk to."""

    def __init__(self):
        self.pushed, self.signed, self.commits = {}, {}, {}

    def workflow(self, version="release-20270105-1"):
        """Runs `publish` the way images.yml does, and returns the images it built."""
        built = []

        def run(*command, must=True):
            if "build" in command:
                name = command[command.index("--tag") + 1]
                digest = f"sha256:{len(self.commits):064x}"
                self.pushed[name], self.commits[digest] = digest, command[command.index("--build-arg") + 1].partition("=")[2]
                built.append(name)
                with open(command[command.index("--metadata-file") + 1], "w", encoding="utf-8") as file:
                    json.dump({"containerimage.digest": digest}, file)
            if "sign" in command:
                self.signed[command[-1].partition("@")[2]] = f"{ACTIONS}images.yml@refs/tags/{version}"
            if "verify" in command and not self.trusted(command):
                assert not must, "the workflow signs what a server would refuse"
                return False
            return True
        with mock.patch.object(publish, "_run", run), mock.patch.object(publish.versions, "git", lambda *_: "c0ffee"), \
                mock.patch.object(publish.versions, "facts", lambda *_: {**RELEASE, "version": version}), \
                contextlib.redirect_stdout(io.StringIO()):
            publish.publish(version)
        return built

    def trusted(self, command):
        name, _, digest = command[-1].partition("@")
        signer = self.signed.get(digest or self.pushed.get(name), "")
        return bool(re.search(command[command.index("--certificate-identity-regexp") + 1], signer))

    def server(self, release=RELEASE, on=("monitoring",)):
        """Has a server take the images of a release, and returns them."""
        def run(command, **_):
            if "pull" in command and command[-1] not in self.pushed:
                raise versions.docker.Failed("not found", "", 1)
            if "verify" in command and not self.trusted(command):
                raise versions.docker.Failed("no matching signatures", "", 1)
            if "inspect" in command and "RepoDigests" in command[-2]:
                return f"{command[-1].rpartition(':')[0]}@{self.pushed[command[-1]]}\n"
            return f"{self.commits[command[-1].partition('@')[2]]}\n" if "inspect" in command else ""
        settings = mock.Mock(on=set(on), get=lambda _: "pull")
        with mock.patch.object(versions.docker, "run", run), mock.patch.object(versions.base, "step"):
            return versions.images(settings, release, {})


class Images(unittest.TestCase):
    def setUp(self):
        self.registry = Registry()

    def test_a_server_takes_what_the_workflow_made_by_its_exact_contents(self):
        self.assertEqual(4, len(self.registry.workflow()))
        taken = self.registry.server()
        self.assertEqual({"api", "web", "database", "monitoring"}, set(taken))
        for name in taken.values():
            self.assertRegex(name, r"^ghcr\.io/diax7/questify-[a-z]+@sha256:[0-9a-f]{64}$")
        self.assertNotIn("monitoring", self.registry.server(on=()))

    def test_the_database_and_the_monitoring_are_made_again_only_when_they_changed(self):
        self.registry.workflow()
        before = self.registry.server()
        built = self.registry.workflow("release-20270106-1")
        self.assertEqual(["api", "web"], [re.search(r"questify-(\w+)", name)[1] for name in built])
        after = self.registry.server({**RELEASE, "version": "release-20270106-1"})
        self.assertEqual((before["database"], before["monitoring"]), (after["database"], after["monitoring"]))
        self.assertNotEqual(before["api"], after["api"])

    def test_one_that_is_there_without_our_signature_is_made_again(self):
        self.registry.workflow()
        self.registry.signed.pop(self.registry.pushed[f"ghcr.io/diax7/questify-database:{RELEASE['database']}"])
        self.assertIn(f"ghcr.io/diax7/questify-database:{RELEASE['database']}", self.registry.workflow())

    def test_a_server_refuses_every_other_signature(self):
        api, database = f"ghcr.io/diax7/questify-api:{RELEASE['version']}", f"ghcr.io/diax7/questify-database:{RELEASE['database']}"
        for name, signer in (
            (api, ""),
            (api, f"{ACTIONS}images.yml@refs/tags/release-20270105-10"),
            (api, f"{ACTIONS}images.yml@refs/heads/main"),
            (api, f"{ACTIONS}other.yml@refs/tags/release-20270105-1"),
            (api, "https://github.com/someone/questify-app/.github/workflows/images.yml@refs/tags/release-20270105-1"),
            (database, f"{ACTIONS}images.yml@refs/heads/release-20270105-1"),
            (database, f"{ACTIONS}images.yml@refs/tags/release-20270105-1-mine"),
        ):
            with self.subTest(signer or "none"):
                self.registry.workflow()
                self.registry.signed[self.registry.pushed[name]] = signer
                with self.assertRaisesRegex(versions.docker.Failed, "no matching signatures"):
                    self.registry.server()

    def test_a_server_refuses_a_tag_that_moved(self):
        self.registry.workflow()
        with self.assertRaisesRegex(Stop, "must never move"):
            self.registry.server({**RELEASE, "commit": "another"})

    def test_only_a_release_is_published(self):
        for name in ("main", "release-1", "release-20270105-1; id", ""):
            with self.subTest(name), self.assertRaises(SystemExit):
                publish.publish(name)


if __name__ == "__main__":
    unittest.main()
