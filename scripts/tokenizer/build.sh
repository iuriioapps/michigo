#!/usr/bin/env bash
# Builds the two files of a tokenizer data release from UniDic 2025.12:
# - the Tokenizer dictionary, a tar.zst archive for the pinned version of Lindera
# - the UniDic Pitch dictionary, a zip
#
# Usage: scripts/tokenizer/build.sh <empty output folder>
#
# It needs Linux (GNU tar), curl, unzip, zip, zstd, about 3 GB of memory and 15 GB of disk. The
# workflow in .github/workflows/tokenizer-release.yml runs it, in about 10 minutes. On a Mac, run it
# in a Linux container with Node 24 and `lindera` installed there. The same input always gives the same
# dictionary files. The hash of an archive can also change with the version of zstd or zip, so the
# app takes it from the published release.
set -euo pipefail

SOURCE_URL='https://clrd.ninjal.ac.jp/unidic_archive/2512/unidic-cwj-202512_full.zip'
SOURCE_SHA256='ca02ad51c8ae238373dcb150eec014f1ad9f05f54c7416a16c2fe444fd4921b3'

scripts=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
output=$(cd "$1" && pwd)
lindera=$(cd "$scripts" && node -p "JSON.parse(fs.readFileSync(require.resolve('lindera').replace(/[^/]*$/, 'package.json'))).version")
name="unidic-2025.12-lindera-$lindera"

# A local run can pass a source zip that it already has.
zip=${UNIDIC_ZIP:+$(realpath -e "$UNIDIC_ZIP")}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"

if [ -z "$zip" ]; then
    zip=$work/source.zip
    curl -fsSL --retry 3 -o "$zip" "$SOURCE_URL"
fi
echo "$SOURCE_SHA256  $zip" | sha256sum --check --quiet

# matrix.def is 8 GB of text, so the scripts read matrix.bin instead.
unzip -q "$zip" lex.csv unk.def char.def matrix.bin 'license/*' -d source

node "$scripts/accent-table.ts" source/lex.csv accents.tsv
node --max-old-space-size=8000 "$scripts/compact.ts" source compacted
rm source/matrix.bin
node "$scripts/build.ts" compacted dictionary
cp -R source/license dictionary/

# No owner, date or order from this computer goes into the archives.
chmod -R a-x,u=rwX,go=rX dictionary
tar --format=ustar --sort=name --owner=0 --group=0 --numeric-owner --mtime=@0 -cf - -C dictionary . |
    zstd -19 -T0 -q -o "$output/$name.tar.zst"

mkdir pitch
mv accents.tsv pitch/
cp source/license/BSD pitch/LICENSE
TZ=UTC touch -d '1980-01-01 00:00:00' pitch/*
(cd pitch && TZ=UTC zip -q -9 -X "$output/unidic-2025.12-pitch.zip" LICENSE accents.tsv)

cd "$output"
sha256sum "$name.tar.zst" unidic-2025.12-pitch.zip > SHA256SUMS
echo "$name" > "$output/NAME"
(cd "$work/dictionary" && find . -type f -print0 | sort -z | xargs -0 sha256sum)
ls -l
cat SHA256SUMS
