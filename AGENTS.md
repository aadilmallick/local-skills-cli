# AGENTS.md

Notes for coding agents that work on `local-skills`. The tool also ships an agent-facing skill:
[`.agents/skills/local-skills-cli/SKILL.md`](.agents/skills/local-skills-cli/SKILL.md).

## What this repo is

A zero-runtime-dependency Deno 2 CLI (`local-skills`) that manages local agent skills: folders with
a `SKILL.md`. It also ships a local web GUI, a bundled agent skill, installers, a landing page and a
Remotion launch video.

## Map

| Area            | Files                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| Entry           | `main.ts` → `src/cli.ts`                                                                                            |
| Command classes | `src/commands/*.ts`, registry in `src/commands/mod.ts`                                                              |
| Domain          | `src/skill.ts` (parse/validate/template), `src/store.ts` (library, discovery, add, link, unlink, remove)            |
| GUI             | `src/gui.ts` (testable actions), `src/page.html` (single page, inline CSS/JS), `src/commands/gui.ts` (HTTP server)  |
| Agent skill     | `.agents/skills/local-skills-cli/SKILL.md`                                                                          |
| Tests           | `tests/skill_test.ts`, `tests/cli_test.ts`, `tests/gui_test.ts`, `tests/e2e_test.ts`, helpers in `tests/helpers.ts` |
| Landing page    | `site/index.html`, `site/screenshots/`, `site/video/launch.mp4`                                                     |
| Video           | `video/` (Remotion 4, `Launch` composition, 1350 frames at 30fps = 45s)                                             |
| Release         | `install.sh`, `install.ps1`, `scripts/generate_homebrew_formula.sh`, `.github/workflows/`                           |
| Docs            | `README.md`, `docs/`, `CHANGELOG.md`, `LAUNCH.md`                                                                   |

## Commands

```bash
deno task check   # type check
deno lint
deno fmt --check  # run `deno fmt` to fix
deno test -A
deno task compile # dist/local-skills
```

The CI gate is `deno fmt --check && deno lint && deno task check && deno test -A`. Do not tag until
the tree is clean and `main` is green.

## Conventions

- One class per command in `src/commands/<name>.ts`. Commands never read `Deno.args`, call
  `Deno.exit` or write to stdout. They get a `CommandContext` and return `{ text, data, exitCode }`.
- Exit codes come from `src/errors.ts`: 0 ok, 1 usage, 2 config, 3 not found, 4 state/invalid, 5 IO.
  Use the typed errors; never invent codes.
- Every data command supports `--json` and returns a stable `data` shape. `progressive-load` always
  prints JSON.
- Keep one version string: `deno.json` and `src/version.ts`. A test asserts they match.
- Cross-platform: use `node:path`, guard `chmod`, handle `HOME`/`USERPROFILE`, use `Deno.Command`
  with argv arrays. Symlinks use junctions on Windows and fall back to copies on failure.
- Never upload anything. State stays in `~/.local-skills` and agent folders.
- GUI actions live in `src/gui.ts` as plain functions so tests can call them without HTTP. HTTP
  handlers stay thin and check `Host`, `Origin` and the bearer token. The page must keep its strict
  CSP and load no external resources.
- In `src/page.html`, create DOM nodes with `textContent` (helper `el()`), never `innerHTML`, so
  skill names and paths cannot inject markup. `deno fmt` formats this HTML file.
- Tests must not touch the real home folder. Use `withSandbox` from `tests/helpers.ts`; it passes
  `--home` and `--agent-root` to isolate the library and agent folders.
- Do not commit `video/out/`, `video/node_modules/`, `dist/` or `.agents/skills/ts-cli-skills/`
  scratch work. `site/screenshots/` and `site/video/launch.mp4` are deliverables and are committed.

## Landing page and video

- Landing page: single HTML file, Tailwind CDN `3.4.17`, theme tokens `ink #07110f`,
  `panel #0b1916`, `mint #8fffc8`, `acid #c5ff75`, `line #1d3930`; fonts Space Grotesk + JetBrains
  Mono. Deployed to GitHub Pages from `site/` by `.github/workflows/pages.yml`.
- Screenshots in `site/screenshots/` are real captures (Chromium/Playwright) of the GUI and of CLI
  output. Re-capture them after GUI changes.
- Video copy lives in `video/src/content.ts`; layout is `video/src/Launch.tsx`. Render with
  `cd video && npm ci && npx remotion render Launch out/launch.mp4`, then copy the result to
  `site/video/launch.mp4`.

## Releasing

See [docs/releasing.md](docs/releasing.md). In short: bump `deno.json`, `src/version.ts`,
`CHANGELOG.md`; commit; push `main`; create and push tag `vX.Y.Z`; the Release workflow runs tests,
builds six targets, writes `SHA256SUMS` and `local-skills.rb`, and publishes the GitHub release.
Verify with `install.sh` against the published release.
