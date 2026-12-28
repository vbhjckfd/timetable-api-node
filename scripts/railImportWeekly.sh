#!/bin/bash
# Weekly suburban timetable import, run by a local Claude scheduled task
# (rail-import-weekly) on a machine that can reach swrailway.gov.ua (it does not answer GitHub's or Google's runners).
# Works in its own detached worktree, so the checkout you edit is never touched:
# scrape ElTrain into data/rail.json, refuse a suspicious drop in trains, run the
# rail tests, then push the commit straight to master, which Cloud Build deploys.
#
#   scripts/railImportWeekly.sh
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$HOME/Library/Application Support/timetable-rail-import"

echo "== $(date -u +%FT%TZ) rail import"
source "$HOME/.nvm/nvm.sh" >/dev/null
nvm use 26 >/dev/null

git -C "$REPO" fetch -q origin master
if [ ! -d "$WORK" ]; then
  git -C "$REPO" worktree add -q --detach "$WORK" origin/master
fi
cd "$WORK"
git reset -q --hard
git checkout -q --detach origin/master
npm ci --silent --no-audit --no-fund

# Trains in force on the day of the import. Around a timetable change ElTrain
# lists the outgoing and the incoming version of a train, so all rows overcount.
count_trains() {
  node -p 'const d = require("./data/rail.json"), day = d.generated_at.slice(0, 10);
    d.trains.filter((t) => t.from <= day && day <= t.to).length'
}

before=$(count_trains)
npm run -s rail:import
after=$(count_trains)
echo "trains: $before -> $after"
# A real timetable change does not lose a third of the trains; a half-broken page might.
if [ "$after" -lt $(( before * 2 / 3 )) ]; then
  echo "Trains dropped from $before to $after; not committing." >&2
  exit 1
fi

TZ=UTC npx vitest run tests/services/railService.test.js tests/services/railGtfs.test.js \
  tests/actions/getRailActions.test.js tests/scripts/railImport.test.js

git add data/rail.json
git commit -q -m "chore(rail): weekly timetable import, $after trains"
git push -q origin HEAD:master
echo "pushed $(git rev-parse --short HEAD)"
