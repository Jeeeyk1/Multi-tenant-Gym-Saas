#!/usr/bin/env bash
# Runs a command with the dev fixture accounts' sign-ins read from the seed file, so passwords never have to be
# read, typed or printed. Quote the command so the variables expand inside:
#
#   db/qa/with-fixture-env.sh 'maestro test .maestro/workouts -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" -e GYM_CODE=DEVGYM'
#   db/qa/with-fixture-env.sh 'pnpm exec tsx db/qa/scenarios.ts clean'
#
# QA_EMAIL / QA_PASSWORD are the member. QA_STAFF_*, QA_TRAINER_* and QA_OWNER_* are the other fixture accounts.
set -euo pipefail

seed="$(cd "$(dirname "$0")/.." && pwd)/seeds/005_dev_fixtures.sql"

# The header comment lists each fixture account as "--   <Role> : <email>   / <password>".
password_for() {
  sed -nE "s#^--[[:space:]]+$1[[:space:]]*:[[:space:]]*$2[[:space:]]*/[[:space:]]*([^[:space:]]+).*#\1#p" "$seed" | head -n 1
}

load() {
  local prefix="$1" role="$2" email="$3" password
  password="$(password_for "$role" "$email")"
  if [[ -z "$password" ]]; then
    echo "Could not find the fixture $role's password in $seed" >&2
    exit 1
  fi
  export "${prefix}_EMAIL=$email" "${prefix}_PASSWORD=$password"
}

load QA Member member@devgym.com
load QA_STAFF Staff staff@devgym.com
load QA_TRAINER Trainer trainer@devgym.com
load QA_OWNER Owner manager@devgym.com

exec bash -c "$1"
