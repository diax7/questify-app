"""Tests of the kit without Docker: `python3 -I -m unittest discover -s ops/server/kit/tests -t ops/server` (ops/server/kit.test.ts
runs them with the rest). Everything the kit would write goes to a folder of its own."""
import atexit
import os
import shutil
import tempfile

FOLDER = tempfile.mkdtemp(prefix="questify-kit-")
atexit.register(shutil.rmtree, FOLDER, ignore_errors=True)
# Before the first import of the kit: it looks at this once.
os.environ["QUESTIFY_ROOT"] = FOLDER
