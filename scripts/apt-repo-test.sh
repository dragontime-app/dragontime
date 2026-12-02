#!/usr/bin/env bash
# End-to-end check of the apt repo with a THROWAWAY key (never the real one): builds the .deb as
# 0.0.1 and 0.0.2, publishes both with scripts/apt-repo.sh, checks the signatures with gpgv, then
# in a clean Ubuntu container installs 0.0.1 from the .deb, upgrades to 0.0.2 through apt, and
# checks the sources file survives a reinstall and goes on purge. Needs Docker.
set -euo pipefail
cd "$(dirname "$0")/.."

work=$(mktemp -d)
chmod 755 "$work" # apt reads file: repos as the unprivileged _apt user
keyring=build/linux/dragontime-archive-keyring.gpg
# The real public key (if committed) is set aside while the test key is in its place.
[ -e "$keyring" ] && mv "$keyring" "$work/real-keyring.gpg"
cleanup() {
  rm -f "$keyring"
  [ -e "$work/real-keyring.gpg" ] && mv "$work/real-keyring.gpg" "$keyring"
  [ -n "${made_creds:-}" ] && rm -f credentials.json
  rm -rf "$work"
}
trap cleanup EXIT

export GNUPGHOME=$work/gnupg
mkdir -m 700 "$GNUPGHOME"
gpg --batch --quiet --passphrase test --quick-gen-key 'DragonTime TEST key <test@invalid>' ed25519 sign 1d
gpg --export > "$keyring" && chmod 644 "$keyring"
export APT_GPG_PRIVATE_KEY=$(gpg --batch --pinentry-mode loopback --passphrase test --armor --export-secret-keys)
export APT_GPG_PASSPHRASE=test

[ -e credentials.json ] || { cp credentials.template.json credentials.json; made_creds=1; }
npm run build
for v in 0.0.1 0.0.2; do
  npx electron-builder --linux deb --publish never \
    -c.extraMetadata.version=$v -c.directories.output="$work/out-$v"
done

dpkg-deb -I "$work/out-0.0.1/DragonTime.deb"
dpkg-deb -c "$work/out-0.0.1/DragonTime.deb" | grep -E 'keyrings|usr/bin|opt/DragonTime/dragontime$'

for v in 0.0.1 0.0.2; do scripts/apt-repo.sh "$work/out-$v/DragonTime.deb" "$work/repo"; done
gpgv --keyring "$PWD/$keyring" "$work/repo/dists/stable/InRelease"
gpgv --keyring "$PWD/$keyring" "$work/repo/dists/stable/Release.gpg" "$work/repo/dists/stable/Release"

docker run --rm -v "$work:/w:ro" ubuntu:24.04 bash -euxc '
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq /w/out-0.0.1/DragonTime.deb >/dev/null
  S=/etc/apt/sources.list.d/dragontime.sources
  cat $S
  # Stand-in for https://apt.dragontime.app: same repo, read from the mounted folder.
  sed -i "s|^URIs: .*|URIs: file:/w/repo|" $S
  apt-get update 2>&1 | grep "w/repo"
  apt-get install -y -qq --only-upgrade dragontime >/dev/null
  test "$(dpkg-query -W -f="\${Version}" dragontime)" = 0.0.2
  grep -q "file:/w/repo" $S   # the edited sources file survived the upgrade
  apt-get remove -y -qq dragontime >/dev/null && test -e $S
  apt-get purge -y -qq dragontime >/dev/null && test ! -e $S
  echo APT_E2E_OK
'
