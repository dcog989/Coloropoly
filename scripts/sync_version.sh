#!/usr/bin/env bash
# Sync the version into every manifest this project has, or with --check verify
# that they already match. Missing files are skipped.
# Called by cog's pre_bump_hooks with the target version, and by the release
# workflow to reject a tag that disagrees with the project version.
set -euo pipefail

usage="usage: sync_version.sh [--check] <version>"
mode=sync
if [ "${1:-}" = "--check" ]; then
    mode=check
    shift
fi
version="${1:?$usage}"

failed=0

verify() {
    local file="$1" current="$2"
    if [ "$current" != "$version" ]; then
        printf 'version mismatch: %s has "%s", expected "%s"\n' "$file" "$current" "$version" >&2
        failed=1
    fi
}

json_version() {
    grep -m1 -oE '"version"[[:space:]]*:[[:space:]]*"[^"]*"' "$1" | sed -E 's/.*"([^"]*)"$/\1/' || true
}

sync_json() {
    if [ "$mode" = check ]; then
        verify "$1" "$(json_version "$1")"
        return
    fi
    sed -i -E '0,/"version"[[:space:]]*:[[:space:]]*"[^"]*"/s//"version": "'"$version"'"/' "$1"
}

toml_version() {
    sed -n -E 's/^version[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' "$1" | head -n 1
}

sync_toml() {
    if [ "$mode" = check ]; then
        verify "$1" "$(toml_version "$1")"
        return
    fi
    sed -i -E '0,/^version[[:space:]]*=[[:space:]]*"[^"]*"/s//version = "'"$version"'"/' "$1"
}

cmake_version() {
    sed -n -E 's/^project\([^)]*VERSION[[:space:]]+([0-9][^ )]*).*/\1/p' "$1" | head -n 1
}

sync_cmake() {
    if [ "$mode" = check ]; then
        verify "$1" "$(cmake_version "$1")"
        return
    fi
    sed -i -E "s/^(project\([^)]*VERSION[[:space:]]+)[0-9][^ )]*/\1$version/" "$1"
}

pkgbuild_version() {
    sed -n 's/^pkgver=//p' "$1" | head -n 1
}

sync_pkgbuild() {
    if [ "$mode" = check ]; then
        verify "$1" "$(pkgbuild_version "$1")"
        return
    fi
    sed -i "s/^pkgver=.*/pkgver=$version/" "$1"
}

for manifest in package.json src-tauri/tauri.conf.json; do
    if [ -f "$manifest" ]; then
        sync_json "$manifest"
    fi
done

if [ -f pyproject.toml ]; then
    sync_toml pyproject.toml
fi

for cargo in Cargo.toml src-tauri/Cargo.toml; do
    if [ ! -f "$cargo" ]; then
        continue
    fi
    sync_toml "$cargo"

    # Cargo.lock keeps its own copy of the root package version.
    lock="$(dirname "$cargo")/Cargo.lock"
    if [ -f "$lock" ]; then
        pkg="$(sed -n 's/^name[[:space:]]*=[[:space:]]*"\(.*\)"/\1/p' "$cargo" | head -n 1)"
        if [ -n "$pkg" ]; then
            if [ "$mode" = check ]; then
                current="$(awk -v pkg="$pkg" '
                    $0 == "name = \"" pkg "\"" { found = 1; next }
                    found && /^version = "/ { gsub(/^version = "|"$/, ""); print; exit }
                ' "$lock")"
                verify "$lock" "$current"
            else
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
    fi
done

if [ -f CMakeLists.txt ]; then
    sync_cmake CMakeLists.txt
fi

for pkgbuild in packaging/PKGBUILD .pkg/PKGBUILD; do
    if [ -f "$pkgbuild" ]; then
        sync_pkgbuild "$pkgbuild"
    fi
done

if [ "$mode" = check ]; then
    if [ "$failed" -ne 0 ]; then
        exit 1
    fi
    echo "versions match $version"
else
    echo "synced version $version"
fi
