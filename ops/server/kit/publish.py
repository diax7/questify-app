"""The other end of `IMAGES=pull` (versions.py): builds the images of a release, pushes them to the registry and signs them. Our
workflow .github/workflows/images.yml runs it for every release tag, on a machine of GitHub's that is thrown away afterwards.

Signing takes no key that could be lost: GitHub tells Sigstore which workflow and which tag this run is, and that is what the signature
says. A server takes an image only with that signature on it."""
import json
import os
import subprocess
import tempfile

from kit import versions
from kit.base import KIT

BUILDER = "questify-images"


def publish(version):
    if not versions.NAME.fullmatch(version):
        raise SystemExit(f"{version} is not the name of a release: they look like release-20270105-1.")
    tree = KIT.removesuffix("/ops/server")
    release = versions.facts(tree, version, versions.git(tree, "rev-parse", "HEAD"))
    _run("docker", "buildx", "create", "--name", BUILDER, "--driver", "docker-container", "--driver-opt", f"image={versions.BUILDKIT}")
    for part, tag in versions.tags(release).items():
        repository = f"{versions.REGISTRY}/questify-{part}"
        check = versions.signature(part, version)
        # The same database and monitoring as in the last release: a server that has them already does not start them again.
        if part in versions.PARTS and _cosign(*check, f"{repository}:{tag}", must=False):
            _note(f"{repository}:{tag} is there already, signed for an earlier release")
            continue
        exact = f"{repository}@{_build(part, f'{repository}:{tag}', tree, release['commit'])}"
        _cosign("sign", "--yes", exact)
        # As every server will.
        _cosign(*check, exact)
        _note(f"{repository}:{tag} is {exact.rpartition('@')[2]}")


def _build(part, name, tree, commit):
    with tempfile.TemporaryDirectory() as folder:
        _run("docker", "buildx", "build", "--builder", BUILDER, "--push", "--metadata-file", f"{folder}/made.json", "--tag", name,
             *versions.recipe(part, tree, commit))
        with open(f"{folder}/made.json", encoding="utf-8") as file:
            return json.load(file)["containerimage.digest"]


def _cosign(*words, must=True):
    """Cosign from its pinned image, with this run's sign-in to the registry and its right to ask GitHub who it is."""
    config = os.environ.get("DOCKER_CONFIG") or os.path.expanduser("~/.docker")
    return _run("docker", "run", "--rm", "--user", f"{os.getuid()}:{os.getgid()}", "--env", "HOME=/tmp",
                "--volume", f"{config}/config.json:/docker/config.json:ro", "--env", "DOCKER_CONFIG=/docker",
                "--env", "ACTIONS_ID_TOKEN_REQUEST_URL", "--env", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", versions.COSIGN, *words, must=must)


def _run(*command, must=True):
    print("$", *command, flush=True)
    return subprocess.run(command, check=must, timeout=3600).returncode == 0


def _note(text):
    """Into the run's log and onto the page GitHub shows for it."""
    print(text, flush=True)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as page:
            page.write(f"- {text}\n")
