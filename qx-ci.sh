#!/bin/bash
# Only in the throw-away branches check/…: like qx-e2e.sh, for lint, types and all tests without a browser.
pnpm ci:real; echo "QX-RESULT $?"
