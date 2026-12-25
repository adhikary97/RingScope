#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/model_assets.py --group runtime
(cd ring_reader && npm ci)
echo 'Dependencies installed. Run: bash scripts/test.sh'
