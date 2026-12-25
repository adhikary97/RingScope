#!/bin/bash
set -eo pipefail
cd "$(dirname "$0")/../ring_reader"
npm run build
npx cap sync ios
