#!/usr/bin/env bash
# Sync the version into every manifest this project has. Missing files are skipped.
# Called by cog's pre_bump_hooks with the target version.
set -euo pipefail

version="${1:?usage: sync_version.sh <version>}"

set_version_json() {
    sed -i -E '0,/"version"[[:space:]]*:[[:space:]]*"[^"]*"/s//"version": "'"$version"'"/' "$1"
}

if [ -f package.json ]; then
    set_version_json package.json
fi

if [ -f src-tauri/tauri.conf.json ]; then
    set_version_json src-tauri/tauri.conf.json
fi

if [ -f pyproject.toml ]; then
    sed -i -E '0,/^version[[:space:]]*=[[:space:]]*"[^"]*"/s//version = "'"$version"'"/' pyproject.toml
fi

for cargo in Cargo.toml src-tauri/Cargo.toml; do
    if [ ! -f "$cargo" ]; then
        continue
    fi
    sed -i -E '0,/^version[[:space:]]*=[[:space:]]*"[^"]*"/s//version = "'"$version"'"/' "$cargo"

    # Cargo.lock keeps its own copy of the root package version.
    lock="$(dirname "$cargo")/Cargo.lock"
    if [ -f "$lock" ]; then
        pkg="$(sed -n 's/^name[[:space:]]*=[[:space:]]*"\(.*\)"/\1/p' "$cargo" | head -n 1)"
        if [ -n "$pkg" ]; then
            awk -v pkg="$pkg" -v ver="$version" '
                {
                    if (wanted) { sub(/^version = .*/, "version = \"" ver "\""); wanted = 0 }
                    print
                    if ($0 == "name = \"" pkg "\"") wanted = 1
                }
            ' "$lock" > "$lock.tmp"
            mv "$lock.tmp" "$lock"
        fi
    fi
done

if [ -f CMakeLists.txt ]; then
    sed -i -E "s/^(project\([^)]*VERSION[[:space:]]+)[0-9][^ )]*/\1$version/" CMakeLists.txt
fi

for pkgbuild in packaging/PKGBUILD .pkg/PKGBUILD; do
    if [ -f "$pkgbuild" ]; then
        sed -i "s/^pkgver=.*/pkgver=$version/" "$pkgbuild"
    fi
done

echo "synced version $version"
