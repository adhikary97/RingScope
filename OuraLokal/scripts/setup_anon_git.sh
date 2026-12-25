#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -d .git ]; then
  echo 'Run git init in the release directory first.' >&2
  exit 1
fi
git config --local user.name anonymous
git config --local user.email anonymous@users.noreply.github.com
git config --local commit.gpgSign false
git config --local tag.gpgSign false
git config --local core.autocrlf input
echo 'Local commit identity configured. This does not anonymize accounts, network activity or commit timestamps.'
