#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../ring_reader"
exec bash build-ipa.sh
