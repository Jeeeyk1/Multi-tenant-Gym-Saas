#!/usr/bin/env bash
# Runs a command with the dev fixture member's sign-in in QA_EMAIL and QA_PASSWORD, read from the seed file,
# so the password never has to be read, typed or printed. Quote the command so the variables expand inside:
#
#   db/qa/with-fixture-env.sh 'maestro test .maestro/workouts -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" -e GYM_CODE=DEVGYM'
#   db/qa/with-fixture-env.sh 'pnpm exec tsx db/qa/scenarios.ts clean'
set -euo pipefail

seed="$(cd "$(dirname "$0")/.." && pwd)/seeds/005_dev_fixtures.sql"
export QA_EMAIL='member@devgym.com'
# The header comment lists each fixture account as "--   Member : <email>   / <password>".
QA_PASSWORD="$(sed -nE "s#^--[[:space:]]+Member[[:space:]]*:[[:space:]]*${QA_EMAIL}[[:space:]]*/[[:space:]]*([^[:space:]]+).*#\1#p" "$seed" | head -n 1)"
if [[ -z "$QA_PASSWORD" ]]; then
  echo "Could not find the fixture member's password in $seed" >&2
  exit 1
fi
export QA_PASSWORD

exec bash -c "$1"
