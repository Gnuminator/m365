#!/bin/sh
# Runs every check CI runs. Run it before every push: npm run preflight
# Needs python3 and node 20 or newer. No packages to install.
set -e
cd "$(dirname "$0")/.."
before=$(git diff HEAD 2>/dev/null | cksum)

echo "1/7 room content"
python3 -I content/validate.py

echo "2/7 knowledge base records"
python3 -I content/validate_kb.py
python3 -I -m unittest discover -s content/tests

echo "3/7 secrets"
node scripts/secret-scan.mjs

echo "4/7 em and en dashes"
sh scripts/check-dashes.sh .

echo "5/7 JavaScript syntax"
find js tests scripts \( -name '*.js' -o -name '*.mjs' \) -print | sort | while read -r f; do
  node --check "$f" || exit 1
done

echo "6/7 engine and secret scan tests"
node --test $(find tests -name '*.test.mjs' | sort)

echo "7/7 workflow sha pins are on main"
# Needs the gh CLI signed in. The Actions token of this repo cannot read the private claude-workspace repo,
# so in CI an unreadable pin is a loud warning, not a failure. Agents run this step with gh signed in.
if [ "${GITHUB_ACTIONS:-}" = "true" ]; then PIN_CHECK_UNREADABLE=warn; export PIN_CHECK_UNREADABLE; fi
node scripts/check-workflow-pins.mjs

echo "7b/7 test count floor (tests can be added, not removed)"
node scripts/check-test-floor.mjs

echo "8/8 the tests did not change any tracked file"
# A test can rewrite a checker or a validator while it runs (found by independent review). In CI the tree is a clean
# checkout, so any change to a tracked file made during this run is a failure. Locally the check compares with the start.
after=$(git diff HEAD 2>/dev/null | cksum)
if [ "$before" != "$after" ]; then
  echo "A tracked file changed while preflight ran. Tests must not edit the repo."
  git diff HEAD --stat
  exit 1
fi

echo "preflight passed"
