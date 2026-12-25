"""Versions: finding a release in the git repository, taking it out into its own folder, and its images: built on this machine
from exactly that release, or pulled and checked against the signature our own workflow put on them."""
import json
import os
import re
import shutil
import subprocess

from kit import base, docker, machine
from kit.base import KIT, PROJECT, RELEASES, STATE, Stop

NAME = re.compile(r"release-(\d{8})-(\d+)")
REPOSITORY = "diax7/questify-app"
# Where the workflow puts the images. Another registry only where the kit is being proven.
REGISTRY = os.environ.get("QUESTIFY_REGISTRY", f"ghcr.io/{REPOSITORY.split('/')[0]}")
SIGNER = f"https://github.com/{REPOSITORY}/.github/workflows/images.yml@refs/tags/"
VOUCHER = "https://token.actions.githubusercontent.com"
COSIGN = "ghcr.io/sigstore/cosign/cosign:v3.1.7@sha256:14c59b6bf8c81a92558aef3628978860e0ca4997797cff8d1bb363d61266134d"
BUILDKIT = "moby/buildkit:v0.35.2@sha256:806a47f64ca083ba5729962932a9a5221cce2caf09948e20e671161835091f0c"
# What is built from the whole release, and what from one folder of it. The second kind is named after the folder's contents, so
# that an upgrade which does not touch them does not restart them either.
APPS = {"api": "Dockerfile", "web": "Dockerfile.web"}
PARTS = {"database": "ops/server/database", "monitoring": "ops/monitoring/stack"}


def age(version):
    """Orders versions: release-20270105-2 comes after release-20270105-1."""
    return tuple(int(part) for part in NAME.fullmatch(version).groups())


def git(source, *arguments, what=None):
    # The person who cloned it may be another user than root; this trusts that one folder and nothing else.
    return docker.run(["git", "-c", f"safe.directory={source}", "-C", source, *arguments], what=what or "git", timeout=600).strip()


def source(state):
    """The git repository the releases come from: the one this kit was started from, or the one an earlier install noted."""
    here = KIT.removesuffix("/ops/server")
    if os.path.exists(f"{here}/.git"):
        return here
    if state.get("source") and os.path.exists(f"{state['source']}/.git"):
        return state["source"]
    raise Stop("The git repository with the releases is not here. Clone it again (docs/SERVER.md, step 3) and run this from there:\n"
               "  sudo /opt/questify/ops/server/questify ...")


def this_release():
    """The release this kit was taken out of, or None when it runs from a git checkout."""
    text = base.read(f"{KIT}/../../release.json", "")
    return json.loads(text) if text else None


def pick(folder, asked):
    """The version to install: the one asked for, or the release tag the checkout stands on."""
    if not asked:
        tags = [tag for tag in git(folder, "tag", "--points-at", "HEAD").split() if NAME.fullmatch(tag)]
        if not tags:
            raise Stop("This checkout does not stand on a release. Choose one of them:\n"
                       f"  git -C {folder} tag --list 'release-*'\n  questify install release-...")
        return max(tags, key=age)
    if not NAME.fullmatch(asked):
        raise Stop(f"{asked} is not the name of a release: they look like release-20270105-1.")
    return asked


def commit_of(folder, version, fetch=True):
    """The commit behind a release tag. Tags this machine does not know yet are fetched."""
    def look():
        try:
            return git(folder, "rev-parse", "--verify", "--quiet", f"refs/tags/{version}^{{commit}}")
        except docker.Failed:
            return ""
    found = look()
    if not found and fetch:
        git(folder, "fetch", "--quiet", "--tags", what="Fetching the releases")
        found = look()
    if not found:
        raise Stop(f"There is no release {version}. The newest ones: git -C {folder} tag --list 'release-*' | tail")
    return found


def take_out(folder, version, commit):
    """Puts the release's own copy of this kit into releases/<version>, which nobody edits, and returns that folder."""
    target = f"{RELEASES}/{version}"
    known = json.loads(base.read(f"{target}/release.json", "{}"))
    if known.get("commit") not in (None, commit):
        raise Stop(f"{version} is another commit than when it was installed here ({known['commit'][:12]}). A release tag must "
                   "never move: make a new release (docs/RELEASE.md).")
    if known:
        return target
    _unpack(folder, commit, f"{target}.new", "ops")
    base.write(f"{target}.new/release.json", json.dumps(facts(folder, version, commit), indent=2) + "\n", 0o644)
    os.rename(f"{target}.new", target)
    return target


def facts(folder, version, commit):
    """What a release is: its name, its commit, and a short name for what is in each folder that has an image of its own."""
    return {"version": version, "commit": commit,
            **{part: git(folder, "rev-parse", f"{commit}:{path}")[:16] for part, path in PARTS.items()}}


def _unpack(folder, commit, target, *paths):
    shutil.rmtree(target, ignore_errors=True)
    base.folder(target)
    with subprocess.Popen(["git", "-c", f"safe.directory={folder}", "-C", folder, "archive", "--format=tar", commit, *paths],
                          stdout=subprocess.PIPE) as tar:
        unpacked = subprocess.run(["tar", "-x", "-C", target, "--no-same-owner"], stdin=tar.stdout, check=False)
    if tar.returncode or unpacked.returncode:
        shutil.rmtree(target, ignore_errors=True)
        raise Stop("The release could not be taken out of the git repository: is the disk full?")


def hand_over(folder, words, lock):
    """Goes on with the release's own kit: a version is always installed by the kit that was tested with it."""
    os.set_inheritable(lock, True)
    program = f"{folder}/ops/server/questify"
    os.execve(program, [program, *words], {**os.environ, "QUESTIFY_LOCK": str(lock)})


# ---- images -----------------------------------------------------------------------------------------------------------

def tags(release):
    """The four images of a release, and the tag each has."""
    return {**{part: release["version"] for part in APPS}, **{part: release[part] for part in PARTS}}


def recipe(part, tree, commit):
    """What `docker buildx build` is told, to make an image from a release that lies in the folder `tree`."""
    place = ["--file", f"{tree}/{APPS[part]}", tree] if part in APPS else [f"{tree}/{PARTS[part]}"]
    return ["--provenance=false", "--build-arg", f"RELEASE_SHA={commit}", *place]


def signature(part, version):
    """What Cosign is told, to check who signed an image: our own workflow, and an app's image for this very release. The other two
    images may have been made for an earlier one."""
    signer = re.escape(SIGNER + version) if part in APPS else re.escape(SIGNER) + NAME.pattern
    return ["verify", "--certificate-identity-regexp", f"^{signer}$", "--certificate-oidc-issuer", VOUCHER]


def images(settings, release, state):
    """The four images of a release: {"api": reference, "web": …, "database": …, "monitoring": …}."""
    wanted = {part: tag for part, tag in tags(release).items() if part != "monitoring" or "monitoring" in settings.on}
    if settings.get("IMAGES") == "pull":
        return {part: _pull(part, tag, release) for part, tag in wanted.items()}
    names = {part: f"{PROJECT}-{part}:{tag}" for part, tag in wanted.items()}
    missing = [part for part, name in names.items()
               if not docker.image_id(name) or (part in APPS and _made_from(name) != release["commit"])]
    if missing:
        _build(missing, names, release, source(state))
    return names


def _made_from(name):
    """The commit an image of the API or the website was built from (the label at the end of both Dockerfiles)."""
    label = '{{index .Config.Labels "org.opencontainers.image.revision"}}'
    return docker.run(["docker", "image", "inspect", "--format", label, name]).strip()


def _pull(part, tag, release):
    name = f"{REGISTRY}/questify-{part}:{tag}"
    base.step(f"Pulling {name}")
    docker.run(["docker", "pull", "--quiet", name], timeout=1800, what=f"Pulling {name}")
    exact = docker.run(["docker", "image", "inspect", "--format", "{{index .RepoDigests 0}}", name]).strip()
    docker.run(["docker", "run", "--rm", *_cosign_options(), COSIGN, *signature(part, release["version"]), exact], timeout=300,
               what=f"Checking who signed {name} (it must be our own workflow; nothing was changed)")
    if part in APPS and _made_from(exact) != release["commit"]:
        raise Stop(f"{name} was made from another commit than the {release['version']} on this machine. A release tag must never move: "
                   "make a new release (docs/RELEASE.md).")
    return exact


def _cosign_options():
    """Nothing on a server: Cosign asks Sigstore whom to trust. Only the proof, which has no way out, brings a list of its own."""
    return os.environ.get("QUESTIFY_COSIGN_OPTIONS", "").split()


def _builder():
    """A builder of its own, that gives way to the game: a small share of the processors, a limit on memory, a small cache."""
    told = os.environ.get("QUESTIFY_BUILDER")
    if told:
        return told
    name = f"{PROJECT}-builder"
    try:
        docker.run(["docker", "buildx", "inspect", name])
        return name
    except docker.Failed:
        pass
    base.write(f"{STATE}/buildkitd.toml", '[worker.oci]\n  gc = true\n  maxUsedSpace = "12GB"\n', 0o644)
    memory = machine.plan(10)["builder"]
    docker.run(["docker", "buildx", "create", "--name", name, "--driver", "docker-container", "--driver-opt", f"image={BUILDKIT}",
                "--driver-opt", f"cpu-shares=128,memory={memory}m,memory-swap={2 * memory}m",
                "--buildkitd-config", f"{STATE}/buildkitd.toml"], what="Setting up the builder")
    return name


def _build(parts, names, release, folder):
    """One after the other, from a fresh copy of the release: nothing that lies about in a checkout can get into an image."""
    builder, tree = _builder(), f"{STATE}/build"
    base.step(f"Taking {release['version']} out for building")
    _unpack(folder, release["commit"], tree)
    try:
        for part in parts:
            base.step(f"Building the {part} image ({'some minutes' if part in APPS else 'a minute'})")
            docker.run(["docker", "buildx", "build", "--builder", builder, "--load", "--quiet", "--label", f"questify.project={PROJECT}",
                        "--tag", names[part], *recipe(part, tree, release["commit"])], timeout=5400, what=f"Building the {part} image")
    finally:
        shutil.rmtree(tree, ignore_errors=True)
        if "QUESTIFY_BUILDER" not in os.environ:
            docker.run(["docker", "buildx", "stop", builder])


# ---- keeping house ----------------------------------------------------------------------------------------------------

def tidy(state, keep=3):
    """Takes away what no version needs any more: images this kit made, by name, and the folders of old releases."""
    waiting = (state.get("restored") or {}).get("with")
    used = {image for pair in [*state.get("pairs", {}).values(), state.get("previous") or {}, waiting or {}] for image in pair.values()}
    used |= {state.get("tool"), state.get("database_image"), state.get("monitoring_image")}
    for part in (*APPS, *PARTS):
        for repository in (f"{PROJECT}-{part}", f"{REGISTRY}/questify-{part}"):
            _drop_images(repository, used)
    versions = [name for name in os.listdir(RELEASES) if NAME.fullmatch(name)] if os.path.isdir(RELEASES) else []
    wanted = {pair.get("version") for pair in [*state.get("pairs", {}).values(), state.get("previous") or {}]} | {state.get("kit")}
    for version in sorted(versions, key=age)[:-keep]:
        if version not in wanted:
            shutil.rmtree(f"{RELEASES}/{version}", ignore_errors=True)


def _drop_images(repository, used):
    listed = docker.run(["docker", "images", "--no-trunc", "--format", "{{.Repository}}:{{.Tag}} {{.Repository}}@{{.Digest}}", repository])
    for line in listed.splitlines():
        tagged, exact = line.split()
        if tagged in used or exact in used:
            continue
        name = tagged if not tagged.endswith(":<none>") else exact
        try:
            docker.run(["docker", "image", "rm", name])
        except docker.Failed:
            base.log(f"{name} is still in use; left alone")
