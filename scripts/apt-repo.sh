#!/usr/bin/env bash
# Add a .deb to DragonTime's apt repo and re-sign it.
#
#   scripts/apt-repo.sh <package.deb> <repo-dir>
#
# <repo-dir> holds the currently published repo (empty on the first release) and is updated in
# place: pool/main/d/dragontime/*.deb, dists/stable/{Release,InRelease,Release.gpg} and
# dists/stable/main/binary-amd64/Packages(.gz). The pool keeps the newest KEEP versions (default 3)
# so a bad release can be downgraded to; older .debs are deleted.
#
# Signing: APT_GPG_PRIVATE_KEY (armored secret key) and APT_GPG_PASSPHRASE, imported into a
# throwaway GNUPGHOME. Needs dpkg-deb, apt-ftparchive (apt-utils) and gpg.
set -euo pipefail

deb=$(realpath "$1") repo=$2 keep=${KEEP:-3}
: "${APT_GPG_PRIVATE_KEY:?}" "${APT_GPG_PASSPHRASE:?}"

name=$(dpkg-deb -f "$deb" Package)
version=$(dpkg-deb -f "$deb" Version)
arch=$(dpkg-deb -f "$deb" Architecture)
[ "$name" = dragontime ] && [ "$arch" = amd64 ] || { echo "unexpected package $name/$arch" >&2; exit 1; }

pool=pool/main/d/$name
target=$pool/${name}_${version}_${arch}.deb
mkdir -p "$repo/$pool" "$repo/dists/stable/main/binary-$arch"
cd "$repo"

# A published version is immutable: apt caches it by version, so a changed file would fail hash checks.
if [ -e "$target" ] && ! cmp -s "$deb" "$target"; then
  echo "$target already published with different contents; bump the version" >&2
  exit 1
fi
cp "$deb" "$target"

ls "$pool"/*.deb | sort -V | head -n -"$keep" | xargs -r rm -v

apt-ftparchive packages pool > "dists/stable/main/binary-$arch/Packages"
gzip -9n < "dists/stable/main/binary-$arch/Packages" > "dists/stable/main/binary-$arch/Packages.gz"
# The old Release files must go first, or apt-ftparchive would list them in the new Release.
rm -f dists/stable/Release dists/stable/InRelease dists/stable/Release.gpg
release=$(apt-ftparchive \
  -o APT::FTPArchive::Release::Origin=DragonTime \
  -o APT::FTPArchive::Release::Label=DragonTime \
  -o APT::FTPArchive::Release::Suite=stable \
  -o APT::FTPArchive::Release::Codename=stable \
  -o APT::FTPArchive::Release::Architectures="$arch" \
  -o APT::FTPArchive::Release::Components=main \
  release dists/stable)
echo "$release" > dists/stable/Release

GNUPGHOME=$(mktemp -d)
export GNUPGHOME
trap 'rm -rf "$GNUPGHOME"' EXIT
gpg --batch --quiet --import <<< "$APT_GPG_PRIVATE_KEY"
sign() { gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --digest-algo SHA512 "$@" <<< "$APT_GPG_PASSPHRASE"; }
sign --clearsign -o dists/stable/InRelease dists/stable/Release
sign --armor --detach-sign -o dists/stable/Release.gpg dists/stable/Release

echo "repo updated: $name $version; pool now:"
ls "$pool"
