#!/bin/sh
# Mirror repos as git bundles, one file per repo with the full history (issue #569, epic #190).
#
# Usage:
#   scripts/backup/bundles.sh <target dir> [owner/name ...]   make and verify one bundle per repo
#   scripts/backup/bundles.sh --verify <bundle> [<bundle> ...]  only verify bundles
#
# With no repos given it bundles the three project repos.
# Each bundle is made from a mirror clone (git clone --mirror), written with `git bundle create --all`, then checked
# with `git bundle verify`. A bundle that does not verify is deleted and the script exits 1, so a bad backup is never kept.
# For each bundle a line "<sha256>  <file>" goes to <target dir>/SHA256SUMS.
#
# Where repos come from: $BUNDLE_SOURCE_BASE (default https://github.com), as <base>/<owner>/<name>.git.
# Token: never in this file or on a command line. If GH_TOKEN or GITHUB_TOKEN is set it is passed to git through
# environment config. Otherwise git uses whatever credentials it already has (for example `gh auth setup-git`).
# Needs git, sh, mktemp and sha256sum (or shasum). No network except the clones.
set -eu

DEFAULT_REPOS="Gnuminator/m365 Gnuminator/m365-board Gnuminator/claude-workspace Gnuminator/claude-workspace-archive Gnuminator/m365-docs"

# Two checks, in an empty scratch repository (a bundle of full history has no prerequisites):
#   1. git bundle verify, which checks the header and the prerequisites.
#   2. fetch every ref out of the bundle and run git fsck. This one is needed because git bundle verify does not read the
#      pack of a complete history bundle: a truncated bundle still passes step 1 (tested with git 2.43).
verify_one() {
  vdir=$(mktemp -d)
  abs=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
  git init -q "$vdir"
  if git -C "$vdir" bundle verify "$abs" >/dev/null 2>&1 \
    && git -C "$vdir" fetch -q "$abs" 'refs/*:refs/verify/*' >/dev/null 2>&1 \
    && git -C "$vdir" fsck --no-progress >/dev/null 2>&1; then
    rm -rf "$vdir"
    echo "verified: $1"
  else
    rm -rf "$vdir"
    echo "VERIFY FAILED: $1" >&2
    return 1
  fi
}

if [ "${1:-}" = "--verify" ]; then
  shift
  [ "$#" -gt 0 ] || { echo "usage: $0 --verify <bundle> [<bundle> ...]" >&2; exit 2; }
  status=0
  for f in "$@"; do verify_one "$f" || status=1; done
  exit "$status"
fi

[ "$#" -ge 1 ] || { echo "usage: $0 <target dir> [owner/name ...]" >&2; exit 2; }
target=$1
shift
if [ "$#" -eq 0 ]; then
  set -- $DEFAULT_REPOS
fi

base=${BUNDLE_SOURCE_BASE:-https://github.com}
stamp=${BUNDLE_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}
mkdir -p "$target"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT INT TERM

# Pass a token to git without putting it in a file or in argv.
if [ -n "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]; then
  token=${GH_TOKEN:-$GITHUB_TOKEN}
  auth=$(printf 'x-access-token:%s' "$token" | base64 | tr -d '\n')
  export GIT_CONFIG_COUNT=1
  export GIT_CONFIG_KEY_0="http.extraheader"
  export GIT_CONFIG_VALUE_0="Authorization: Basic $auth"
fi
export GIT_TERMINAL_PROMPT=0

sum() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi
}

status=0
for repo in "$@"; do
  case "$repo" in
    */*/*|*..*|/*|*[!A-Za-z0-9_./-]*|"") echo "refusing repo name: $repo" >&2; status=1; continue ;;
    */*) ;;
    *) echo "repo must be owner/name: $repo" >&2; status=1; continue ;;
  esac
  name=$(echo "$repo" | tr '/' '-')
  mirror="$work/$name.git"
  out="$target/$name-$stamp.bundle"
  echo "cloning $repo"
  if ! git clone --mirror --quiet "$base/$repo.git" "$mirror"; then
    echo "CLONE FAILED: $repo" >&2
    status=1
    continue
  fi
  git -C "$mirror" bundle create "$out" --all >/dev/null 2>&1 || { echo "BUNDLE FAILED: $repo" >&2; rm -f "$out"; status=1; continue; }
  if verify_one "$out"; then
    (cd "$target" && sum "$(basename "$out")") >> "$target/SHA256SUMS"
  else
    rm -f "$out"
    status=1
  fi
  rm -rf "$mirror"
done
exit "$status"
