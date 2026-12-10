#!/bin/sh
# Fails when any file under the given folder (default: the current folder) holds an em or en dash.
# Files with a NUL byte are searched too (grep -a). The old check used grep -I, which skipped every file that
# held a single NUL byte, so a dash in such a file passed.
# Only content/validate.py may hold a dash, because it contains the dash itself (its validator rule). A file of
# the same name anywhere else is still checked. Usage: sh scripts/check-dashes.sh [folder]
cd "${1:-.}" || exit 1
EM=$(printf '\342\200\224')
EN=$(printf '\342\200\223')
hits=$(grep -rla --exclude-dir=.git --exclude-dir=node_modules -e "$EM" -e "$EN" . 2>&1) && status=0 || status=$?
if [ "$status" -le 1 ]; then
  hits=$(printf '%s\n' "$hits" | sed 's|^\./||' | grep -v -x -e 'content/validate.py' || true)
  if [ -n "$hits" ]; then status=0; else status=1; fi
fi
if [ "$status" -eq 0 ]; then
  echo "$hits"
  echo "Found em or en dashes in the files above. Use commas, colons or plain hyphens."
  exit 1
elif [ "$status" -ne 1 ]; then
  echo "Dash check could not read some files:"; echo "$hits"
  exit 1
fi
echo "no dashes found"
