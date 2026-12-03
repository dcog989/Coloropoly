# --- just conventions ---------------------------------------------------------------
# - One runner per repo: no Makefile; scripts stay in package.json/Cargo.toml; CI calls `just`, never the tool underneath.
# - Same recipe names everywhere; add a recipe instead of typing the raw tool.
# - Stages exist where the project has them; a missing stage is exempt, lint and format never.
# - `install` is the only `sudo` recipe. Optional: dev, run, package, clean, update, release.
# - check mirrors CI, lockfiles included (`cargo test --locked`, `bun install --frozen-lockfile`); jobs may narrow it to `just lint` / `just test`.
# - Forwarding recipes are one body line, never the script body; cross-directory work lives here, not in a `package.json` script that `cd`s away.
# - Recipes hold only unguessable knowledge: flags, ordering, env vars, install prefixes, tool versions; not a `cargo build` alias.
# - POSIX `sh` unless fish is needed; no secrets, no network in `check`, no system mutation outside `install`.
# - No recipe installs or downloads tools: call them from PATH; CI pins and installs them.
# - CI jobs that lack a tool narrow `check`, never add an install step to a recipe.
# - Hooks pass file lists to `*-staged` and argument recipes.
# - Edit this header in `~/Projects/.scaffold/template/justfile.jinja` first, then the repos.
# --- end just conventions -----------------------------------------------------------

import? 'format.just'

#----------------------------------------------------------------------
# Verify the repo: everything CI checks, plus workflow lint.
default: check

#----------------------------------------------------------------------
# Dependency advisories, with the same ignores CI uses.
audit:
    bun run audit

#----------------------------------------------------------------------
# Production build.
build:
    bun run build

#----------------------------------------------------------------------
# Print the changelog for a tag (`just changelog v1.2.3`).
changelog at:
    cog changelog --at {{ at }}

#----------------------------------------------------------------------
# Everything CI checks, plus workflow lint.
check:
    #!/bin/sh
    [ -d node_modules ] || { echo "dependencies are not installed: run 'just init'" >&2; exit 1; }
    just check-release
    just workflows

#----------------------------------------------------------------------
# Lint, format check, tests with coverage and build.
check-release: lint format-check coverage build

#----------------------------------------------------------------------
# Remove build output and dependencies.
clean:
    bun run clean

#----------------------------------------------------------------------
# Verify a commit message file, as the commit-msg hook passes it.
commit-check file *args:
    cog verify --file {{ file }} {{ args }}

#----------------------------------------------------------------------
# Verify commit messages in a range (`just commits origin/main..HEAD`).
commits range="origin/main..HEAD":
    cog check {{ range }}

#----------------------------------------------------------------------
# Tests with coverage (80% floor).
coverage:
    bun run test:coverage

#----------------------------------------------------------------------
# Hot-reloading dev server.
dev:
    bun run dev

#----------------------------------------------------------------------
# Report which tools the recipes need are missing.
doctor:
    #!/bin/sh
    set -u
    missing=0
    for tool in git bun cog actionlint zizmor typos shfmt taplo yamlfmt; do
        if command -v "$tool" >/dev/null 2>&1; then
            printf 'ok      %s\n' "$tool"
        else
            printf 'MISSING %s\n' "$tool"
            missing=1
        fi
    done
    exit "$missing"

#----------------------------------------------------------------------
# Rewrite formatting and lint fixes.
format: format-config
    bunx biome check --write .

#----------------------------------------------------------------------
# Fail if anything needs formatting.
format-check: format-config-check
    bunx biome format .

#----------------------------------------------------------------------
# Biome over a file list, as the pre-commit hook passes it.
format-staged *files:
    bunx biome check --write --no-errors-on-unmatched --files-ignore-unknown=true {{ files }}

#----------------------------------------------------------------------
# Install dependencies from bun.lock.
init:
    bun install

#----------------------------------------------------------------------
# Biome lint.
lint:
    typos .
    bunx biome lint .

#----------------------------------------------------------------------
# typos over a file list, as the pre-commit hook passes it (--force-exclude keeps the _typos.toml exclusions).
lint-typos-staged *files:
    typos --force-exclude {{ files }}

#----------------------------------------------------------------------
# Preview the build.
preview:
    bun run preview

#----------------------------------------------------------------------
# Bump, commit, tag and push the version from conventional commits.
release:
    cog bump --auto

#----------------------------------------------------------------------
# Test suite.
test:
    bun run test

#----------------------------------------------------------------------
# Test suite with reload.
test-watch:
    bun run test:watch

#----------------------------------------------------------------------
# svelte-check and `bun --check`.
typecheck:
    bun run typecheck

#----------------------------------------------------------------------
# Refresh dependencies to the latest allowed versions.
update:
    bun run update

#----------------------------------------------------------------------
# Lint workflows with actionlint and zizmor (auditor persona).
workflows:
    actionlint
    zizmor --offline --persona=auditor .github/workflows
