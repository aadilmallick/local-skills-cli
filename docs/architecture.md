# Architecture

## Shape

```
main.ts                  Deno.exit(await runCli(Deno.args))
src/cli.ts               argv → command → context → output; help, errors, global flags
src/args.ts              small argv parser (no dependencies)
src/errors.ts            CliError subclasses + ExitCode table
src/command.ts           Command base class + CommandContext / CommandOutput
src/commands/*.ts        one class per command; registry in commands/mod.ts
src/skill.ts             SKILL.md frontmatter parsing, validation, template
src/store.ts             SkillsStore: library, discovery, add, link, unlink, remove
src/gui.ts               guiAction(): plain async functions behind the GUI
src/page.html            single-file GUI page (inline CSS + JS, no external assets)
src/commands/gui.ts      local HTTP server + security checks
src/sdk.ts               programmatic exports
src/version.ts           VERSION (must match deno.json; test enforces it)
```

## Command pattern

Every command is a class that declares `name`, `summary`, `usage`, `details`, `examples`, `options`,
`aliases` and `execute(ctx)`. Commands never read `Deno.args`, call `Deno.exit` or write to stdout.
They receive a `CommandContext` (store, parsed args, IO callbacks) and return
`{ text?, data?, exitCode? }`. `runCli` renders `data` as JSON when `--json` is set, else `text`.

`--help` is generated from these objects, so help cannot drift from the parser. `runCli` handles
help, version, unknown commands and errors before the command runs.

Errors are typed in `src/errors.ts`:

| Code | Error class            | Used for                                                                    |
| ---- | ---------------------- | --------------------------------------------------------------------------- |
| 1    | `UsageError`           | bad flags, missing arguments, unknown subcommands                           |
| 2    | `ConfigError`          | unreadable or invalid `config.json`, invalid `LOCAL_SKILLS_AGENTS`          |
| 3    | `NotFoundError`        | unknown skill, path, source or validation target                            |
| 4    | `StateError`           | invalid skill, name conflict, unsafe overwrite, unknown agent, failed clone |
| 5    | `IOError` / unexpected | permission and IO failures; unexpected exceptions print a stack             |

## State

```
~/.local-skills/
  config.json            { "version": 1, "agents": ["claude", "codex", "antigravity"] }
  skills/<name>/         library copy of each skill (SKILL.md + support files)
```

`SkillsStore.create()` resolves:

- `cwd`: working directory;
- `home`: `--home`, else `LOCAL_SKILLS_HOME`, else `~/.local-skills`;
- `agentRoot`: `--agent-root`, else `LOCAL_SKILLS_AGENT_ROOT`, else the user home
  (`HOME`/`USERPROFILE`);
- `projectRoot`: `--root`, else the nearest ancestor with `.git`, else the nearest ancestor with
  `.agents/skills` that is not the user home, agent root or library; fallback is `cwd`.

Agent folders under `agentRoot`:

| Agent id      | Folder                       |
| ------------- | ---------------------------- |
| `claude`      | `.claude/skills`             |
| `codex`       | `.codex/skills`              |
| `antigravity` | `.gemini/antigravity/skills` |
| `agents`      | `.agents/skills`             |

Config writes are atomic (temp file + rename). Unknown config versions or agent ids are config
errors (exit 2), never silently ignored.

## Discovery

`listSkills()` scans the library, `<project>/.agents/skills` and each agent folder for directories
that contain `SKILL.md` (symlinks are followed for scanning), groups them by folder name, and picks
the library copy as primary if present, then project, then an agent copy. For each name it records:

- validation of the primary path (`src/skill.ts`);
- link state per agent: `linked` when the target is a symlink that resolves to the library copy,
  `copy` when it is a real folder or a link elsewhere, `none` when absent;
- project presence and project link state;
- every location found.

`progressive-load` and `skill path` are thin views over the same records.

## Adding and linking

`addSkills()`:

1. Resolve the source: existing local folder or `SKILL.md`, else parse a git URL (including GitHub
   `/tree/<ref>/<subpath>` links) and `git clone --depth 1` into a temp folder.
2. Find candidates: the root itself if it has `SKILL.md`, else skill folders under the root,
   `skills/*` and `.agents/skills/*`.
3. Validate frontmatter of every candidate. Install under the frontmatter `name`.
4. Preflight conflicts (existing library skill unless `--force`, source equal to target).
5. Copy with `copyDirectory()` (skips `.git` and symlinks).
6. Link to requested agents or default agents; record conflicts instead of overwriting them.
7. Remove the temp clone folder.

`linkSkill()` preflights every target first (existing link to the library = already done; anything
else needs `--force`), then creates symlinks, falling back to junctions on Windows and directory
copies when links are not permitted. `unlinkSkill()` removes symlinks; `removeSkill()` deletes the
library copy and only the links that resolve to it.

## GUI security model

`local-skills gui`:

- binds `127.0.0.1` only; port default `0` (OS picks a free port);
- prints `http://127.0.0.1:<port>/#<random UUID token>`; the token lives in the URL fragment, so it
  is not sent in the request line;
- `GET /` serves the page; every other method or path is denied;
- `POST /` requires header `Host` equal to the bound origin, `Origin` equal to the origin, and
  `Authorization` equal to the token; otherwise 403;
- one request at a time (`busy` flag returns 429);
- headers: `Cache-Control: no-store`, strict CSP (`default-src 'none'`; inline script/style only;
  `connect-src 'self'`; `frame-ancestors 'none'`; `form-action 'none'`),
  `Referrer-Policy:
  no-referrer`, `X-Content-Type-Options: nosniff`;
- the page loads no external fonts, scripts, images or styles; it works offline;
- the page builds DOM with `textContent` only, so skill names, descriptions and paths cannot inject
  markup;
- GUI actions call the same store methods as the CLI. The GUI never passes `force`; it refuses to
  overwrite foreign folders and reports the conflict.

## Cross-platform notes

- Paths use `node:path`. No string concatenation with `/` for user paths.
- `HOME` falls back to `USERPROFILE`.
- `chmod` is skipped on Windows; config and file writes are otherwise portable.
- `git` is invoked with an argv array; missing git becomes a clear state error.
- Deno compile permissions:
  `--allow-read --allow-write --allow-env --allow-run --allow-sys
  --allow-net=127.0.0.1` (network
  is needed only for the local GUI server).

## Tests

- `tests/skill_test.ts`: parser, frontmatter rules, folder validation, template, git URL parsing,
  argv parser.
- `tests/cli_test.ts`: commands in-process against an isolated sandbox (`--home`, `--agent-root`):
  help/version, exit codes, full CRUD, link/unlink/remove, discovery, add (folder, multi-skill,
  invalid, git `file://` clone), progressive-load, skill path, config errors, env defaults.
- `tests/gui_test.ts`: `guiAction` flows, rejection paths, and a spawned GUI server HTTP test for
  host/origin/token checks and API calls, plus an invalid-port test.
- `tests/e2e_test.ts`: spawned `main.ts`processes for help/version, exit codes, progressive-load and
  `skill path`.

The GUI was also checked in a real Chromium browser (Playwright): page load, skill selection,
create, validate, link, unlink, remove, add-form, narrow viewport and zero console errors.
Screenshots from that run are in `site/screenshots/`.
