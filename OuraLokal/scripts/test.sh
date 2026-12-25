#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
(cd ring_reader && npm run build)
exec python3 scripts/run_tests.py --suite all "$@"
