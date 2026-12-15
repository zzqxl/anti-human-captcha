#!/usr/bin/env bash
# Publish the public build and its matching protected module. The FRP client and cloud virtual host stay untouched.
set -euo pipefail
cd "$(dirname -- "$0")/.."
base=/srv/humantest
address=http://127.0.0.1:4319/humantest/
current=$(readlink "$base/current")
[[ $current =~ ^releases/[0-9]{8}-[0-9]{6}$ && -f "$base/$current/index.html" ]] || { echo 'Unknown current release' >&2; exit 1; }
case "${1:-publish}" in
  publish)
    node scripts/audit-build.mjs
    if find dist dist-private -type l -print -quit | grep -q .; then echo 'Unexpected symlink in dist' >&2; exit 1; fi
    next="releases/$(date -u +%Y%m%d-%H%M%S)"
    sudo install -d -m 0755 "$base/private"
    sudo install -m 0644 dist-private/Member-*.js "$base/private/"
    for module in dist-private/Member-*.js; do cmp "$module" "$base/private/${module##*/}"; done
    sudo mkdir -m 0755 "$base/$next"
    sudo install -d -m 0755 "$base/$next/assets"
    sudo install -m 0644 dist/{index.html,mark.svg,NOTICE.txt} "$base/$next/"
    sudo install -m 0644 dist/assets/* "$base/$next/assets/"
    diff -qr dist "$base/$next"
    ;;
  rollback)
    next=$(readlink "$base/previous")
    [[ $next =~ ^releases/[0-9]{8}-[0-9]{6}$ && -f "$base/$next/index.html" ]] || { echo 'No previous release' >&2; exit 1; }
    node scripts/audit-build.mjs "$base/$next" "$base/private"
    ;;
  *) echo 'Use publish or rollback' >&2; exit 2 ;;
esac

swap_link() {
  sudo ln -s "$2" "$base/.$1.$$"
  sudo mv -Tf "$base/.$1.$$" "$base/$1"
}
verify_release() {
  local asset member
  for asset in "$base/$1"/{index.html,mark.svg,NOTICE.txt,assets/*}; do
    curl --noproxy '*' --max-time 6 -fsS "$address${asset#"$base/$1/"}" | cmp - "$asset" || return 1
  done
  member=$(grep -oE 'Member-[a-zA-Z0-9_-]+\.js' "$base/$1"/assets/index-*.js |head -1)
  [[ -n "$member" && -f "$base/private/$member" ]] || return 1
  [[ $(curl --noproxy '*' --max-time 6 -sS -o /dev/null -w '%{http_code}' "${address}assets/$member") == 403 ]] || return 1
  [[ $(curl --noproxy '*' --max-time 6 -sS -o /dev/null -w '%{http_code}' "${address}api/stats") == 401 ]] || return 1
  [[ $(curl --noproxy '*' --max-time 6 -sS -o /dev/null -w '%{http_code}' "${address}studio.html") == 404 ]]
}
swap_link previous "$current"
swap_link current "$next"
if ! verify_release "$next"; then
  swap_link current "$current"
  swap_link previous "$next"
  echo 'Verification failed. Previous release restored.' >&2
  exit 1
fi
echo "Active $next (was $current)"

