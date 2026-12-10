#!/bin/sh
# Checks the snapshot tarballs against SHA256SUMS in the same folder.
# Usage: scripts/kb/verify-snapshot.sh <dir>
# Prints one line per file (OK, FAILED or missing). Exits 1 on any mismatch or missing file, 2 on bad usage.
# The folder holds the tarballs and a SHA256SUMS file in standard sha256sum format.
set -u

dir="${1:-}"
if [ -z "$dir" ] || [ ! -d "$dir" ]; then
  echo "usage: verify-snapshot.sh <dir with SHA256SUMS and the tarballs>" >&2
  exit 2
fi
if [ ! -f "$dir/SHA256SUMS" ]; then
  echo "missing: $dir/SHA256SUMS" >&2
  exit 1
fi

cd "$dir" || exit 2
status=0
# Read the list ourselves so a missing file is reported by name and counts as a failure.
while read -r hash name; do
  [ -z "$hash" ] && continue
  name="${name#\*}"
  if [ ! -f "$name" ]; then
    echo "$name: MISSING"
    status=1
    continue
  fi
  actual=$(sha256sum "$name" | cut -d ' ' -f 1)
  if [ "$actual" = "$hash" ]; then
    echo "$name: OK"
  else
    echo "$name: FAILED"
    status=1
  fi
done < SHA256SUMS

if [ "$status" -eq 0 ]; then
  echo "all files match"
else
  echo "snapshot check failed"
fi
exit "$status"
