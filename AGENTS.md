# Agent Directives

## Project Specifics

- Name: coloropoly
- Description: Color picker, palette generator, image extraction, contrast checker, color set browser SPA
- Tech: Svelte 5 (Runes API), Vite, TypeScript 6 (strict), Tailwind CSS v4, colordx, Biome, Vitest
  - TypeScript pinned at `6.0.3` via overrides — `svelte-check` peer deps don't allow TS 7 yet

### Environment

- fish is the shell: user-facing commands must be fish-compatible.
- `bun` for JS/TS; `yay` (not paru) for AUR packages.
- `sudo` needs a password: give the exact command for the user to run.

### Key Files

- `src/main.ts` — entry point, mounts `App.svelte`
- `src/App.svelte` — shell, theme bootstrap, URL hash color sync, Color Sets section mount
- `src/lib/context.ts` — `getApp()` accessor for the root store
- `src/lib/stores/*.svelte.ts` — runes state: `root` (app facade), `color`, `engine`, `image`, `paintbox` (localStorage), `theme` (localStorage), `toast`
- `src/lib/panels/*.svelte` — picker, generate, image, contrast, paintbox panels
- `src/lib/modals/*.svelte` — export, search, info dialogs
- `src/lib/components/*.svelte` — sliders, swatches, grid, title, toast
- `src/lib/utils/strategies.ts` — export strategies (code + visual) with named palette support
- `src/lib/utils/palette-sets.ts` — color set parsing, filtering, sorting, APCA text choice
- `src/lib/data/color-sets.ts` — palette set manifest and lazy loader
- `src/lib/data/sets/*.json` — 24 curated palette sets
- `src/lib/layout/ColorSetsSection.svelte` — color sets browser section
- `src/lib/components/ColorBlindFilters.svelte` — color-vision simulation SVG filters
- `src/lib/utils/import-strategies.ts` — DTCG JSON and GPL palette import
- `src/lib/utils/formatters.ts` — color parsing and value formatting
- `src/lib/utils/generate.ts`, `image-palette.ts`, `color-clusters.ts`, `text-contrast.ts` — pure logic
- `src/lib/utils/format.test.ts` — tests; every logic util has a colocated `.test.ts`
- `src/lib/workers/color-analysis.ts` — image analysis worker (histogram clustering)
- `src/lib/workers/color-name-search.ts` — color name search worker
- `src/lib/data/colors.ts` — 30,000+ named colors

### Architecture

- Static SPA: no backend, no router, no API calls. Everything runs in the browser.
- State lives in runes stores; components read it through `getApp()`.
- Heavy work (image clustering, name search) runs in the two workers; the algorithms live in tested utils, not in the worker.
- Color Sets load one palette JSON at a time through `import.meta.glob`; the section reads state through `getApp()` like the panels.
- The current color mirrors to the URL hash and is restored on load.

### Workflow

| Command                | Action                                              |
| ---------------------- | --------------------------------------------------- |
| `just check`           | Everything CI checks: `check-release` + `workflows` |
| `just check-release`   | Biome + typecheck + test:coverage + build           |
| `just workflows`       | Workflow lint (actionlint + zizmor)                 |
| `just audit`           | Dependency advisories (same ignores as CI)          |
| `just dev`             | Start dev server (<http://localhost:5173>)          |
| `just test`            | Vitest                                              |
| `just lint`            | Linter alone (Biome)                                |
| `just format`          | All fixes: Biome auto-fix (format/lint/imports)     |
| `just build`           | Production build                                    |
| `just clean`           | Remove coverage, dist and node_modules              |
| `bun install`          | Install deps, installs git hooks                    |
| `just preview`         | Preview build                                       |
| `just typecheck`       | svelte-check + `bun --check`                        |
| `just coverage`        | Vitest with coverage (80% floor)                    |
| `just changelog <tag>` | Print the changelog for a tag                       |

### Tools

- File tools (glob, grep, read, write, edit, shell) are called directly, never as `tools.*` inside `execute`, which exposes only `browser.*`, `opencode.*` and `search()` results.

### Patterns

- Add feature: pure logic in `src/lib/utils/` with a test, state in the relevant store, UI in a panel or section.
- New export format: extend `ExportStrategyName` and the strategy map in `src/lib/utils/strategies.ts`; it is picked up by `exportCode`/`exportSource` and the Export Modal.
- Add a color set: drop `{ "colors": { name: hex } }` in `src/lib/data/sets/<id>.json` and add its id and title to `COLOR_SETS` in `src/lib/data/color-sets.ts`.
- Color parsing/formatting: use `safeColor`/`formatColor` from `formatters.ts`; do not re-implement parsing.
- Heavy computation: export a pure function from `src/lib/utils/`, call it from the worker.
- UI state access: `getApp()` from `src/lib/context.ts`, not direct store imports, where a component is involved.

### Verification

- `just check` must pass: Biome, typecheck, tests with coverage, build, and workflow lint.
- Coverage floor is 80% (lines, statements, functions, branches). `stores/`, `workers/`, `visual-strategies.ts`, `context.ts`, `constants.ts`, and `data/` are excluded — keep logic in `src/lib/utils/` so it is covered.

### Releasing

- Commits are Conventional Commits; Lefthook `commit-msg` runs `cog verify`, CI runs `cog check`.
- `just release` (`cog bump --auto`) runs pre-bump hooks (`scripts/release_guard.sh`, `cog check`, `just audit`, `just check`, `scripts/sync_version.sh`), then pushes and pushes the tag. The tag runs the Release workflow, which publishes the GitHub release with the tag's changelog as notes and a source archive plus `CHANGELOG.md` as assets.
- CI runs `just check-release` and `just workflows`; the `v*` tag runs the Release workflow.
- Never run `just release`, `cog bump`, or the push/release hooks unless explicitly instructed.

### File System Access

- Root: `/home/bubba/Projects/Coloropoly/`
- Allowed: All subdirectories except disallowed
- Read-Only: `.env*`, `.git/`
- Disallowed: `.assets/`, `.context/`, `.docs/`, `.git/`, `.repomix/`, `.repomixignore`, `node_modules/`, `dist/`, `build/`, `.svelte-kit/`, `bun.lock`, `repomix.*.json`
- Require confirmation: adding/removing dependencies, destructive operations, any operation outside project root. Docs and release config (`README.md`, `AGENTS.md`, `cog.toml`, `scripts/`, `.github/`) are editable when the task requires it.

---

## General Guidelines

### Code Changes

Apply these to code; answer other questions normally.

- Smallest complete change: reuse an existing helper the way the code does; else the stdlib or platform; else an installed dependency; else one line; else the minimum new code. No dependency for a few lines.
- Know the blast radius before editing: what it breaks for users (data it would destroy or expose, callers that stop working), and every caller, test, fixture, config and export it touches. Then finish it.
- Keep the codebase's structure: its layers, interfaces and conventions; improve incrementally, no rewrites; split files over 400 lines that mix concerns.
- When sizes tie, pick the option correct on edge cases; a one-liner that needs decoding is not short.
- For non-trivial work, propose the approach and confirm first, architectural changes included.
- No speculative options, flags, wrappers or "for later" code. Deletion beats addition: if the feature need not exist, say so in one line.
- Bug fix: root cause once in the shared code; moved or merged code keeps its validation and error handling.
- Never cut: input validation at trust boundaries, error handling that prevents data loss, security, accessibility, calibration the hardware needs, anything the user asked for.
- Named constants, no magic numbers; explicit types where the language has them; explicit error types, no suppressed exceptions.
- Comment only the non-obvious why; a known limit gets `shortcut: <the limit>, <when to upgrade>`.
- Docs: update existing ones when a public interface changes; create none unless asked.
- No git mutations (commit, push, reset, rebase, amend) unless instructed.
- KDE HIG; APCA over WCAG; international spelling.

### Testing

- Test only logic worth guarding. No tests for trivial changes or what the environment cannot verify (UI layout, click mapping).
- Risky logic (branching, loops, parsers, money, security, permissions) gets one small test or an assert-based self-check.

### Commits

- Print a conventional commit message in a fenced block on completion. Body only when the why is not obvious. The body is one line with no newlines.

### Style

- One idea per sentence and line. Answer first; at most two lines of support.
- Instructions: numbered, one action each, no recap.
- Essential facts only. A question ends with a one-sentence `TL;DR:`.
- No preamble, restating, hedging, disclaimers, self-reference, closing offers, alternatives, or footers.
- State a risk only with a concrete failure mode and trigger.
- Ask when requirements are ambiguous.
