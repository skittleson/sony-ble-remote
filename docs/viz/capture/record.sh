#!/usr/bin/env bash
# Record the BLE wire while the PWA drives a shutter fire.
set -euo pipefail

echo "REMINDER:"
echo "  - The camera must be ON and in BLE range of the adapter."
echo "  - btmon needs sudo: stay at the terminal to approve it."
echo "  - Start this BEFORE pressing the shutter; stop it with Ctrl-C after."
echo "  - Output: /tmp/sg-capture.btt"
echo

sudo btmon -w /tmp/sg-capture.btt