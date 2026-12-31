# local-skills

One library for the agent skills on your machine. `local-skills` keeps skills as plain folders with
a `SKILL.md`, links them into the folders that Claude Code, Codex, Antigravity and shared `.agents`
read, and gives agents a JSON index so they can pick the right skill without loading all of them.

```bash
local-skills add https://github.com/owner/my-skills
local-skills link release-notes --agent claude --agent codex
local-skills gui
```

Everything stays on your machine. There is no account, no server and no upload.

## Why

- **One copy of each skill.** The library lives in `~/.local-skills/skills`. Agent folders get
  symlinks to that copy, so editing one `SKILL.md` updates every agent.
- **Know what is where.** `local-skills list` shows every skill in the library, the project's
  `.agents/skills` and each agent folder, with the agents it is linked to.
- **Validate before agents read it.** `local-skills validate` checks `SKILL.md` frontmatter, folder
  name and body, and exits 4 on any problem.
- **Built for agents too.** `local-skills progressive-load` prints only skill frontmatter as JSON;
  `local-skills skill path <name>` returns the folder for the skill the agent picked.
- **Local web UI.** `local-skills gui` serves a page on `127.0.0.1` to browse skills, read
  `SKILL.md`, add, validate, link, unlink and remove.
- **Single binary.** Compiled for Linux, macOS and Windows on x86_64 and aarch64. No runtime needed.

## Install

macOS and Linux (curl, verifies the SHA-256 checksum):

```bash
curl -fsSL https://raw.githubusercontent.com/aadilmallick/local-skills-cli/main/install.sh | sh
```

Windows (PowerShell, verifies the SHA-256 checksum):

```powershell
irm https://raw.githubusercontent.com/aadilmallick/local-skills-cli/main/install.ps1 | iex
```

Pin a version with `LOCAL_SKILLS_VERSION=0.1.0` (or `$env:LOCAL_SKILLS_VERSION = "0.1.0"` in
PowerShell). Change the destination with `INSTALL_DIR=/some/bin`.

Homebrew (needs the `homebrew-local-skills-cli` tap to be published, see
[docs/releasing.md](docs/releasing.md)):

```bash
brew tap aadilmallick/local-skills-cli
brew trust aadilmallick/local-skills-cli
brew install local-skills
```

Prebuilt binaries for all six targets, `SHA256SUMS` and the generated `local-skills.rb` formula are
on the [releases page](https://github.com/aadilmallick/local-skills-cli/releases).

From source:

```bash
deno task compile   # writes dist/local-skills
# or run directly
deno run -A main.ts --help
```

## Quick start

```bash
local-skills new release-notes --description "Write release notes from git history"
# Created skill release-notes at ~/.local-skills/skills/release-notes

local-skills link release-notes
# Linked release-notes → claude (~/.claude/skills/release-notes)
# Linked release-notes → codex (~/.codex/skills/release-notes)
# Linked release-notes → antigravity (~/.gemini/antigravity/skills/release-notes)

local-skills add ./my-other-skill --agent claude
# Installed my-other-skill at ~/.local-skills/skills/my-other-skill
#   linked: claude

local-skills add https://github.com/owner/my-skills
# installs every skill found under skills/*, .agents/skills/* or repo root

local-skills list
local-skills validate
local-skills show release-notes
local-skills gui
```

## Where skills live

| Location       | Path                                  | Notes                                              |
| -------------- | ------------------------------------- | -------------------------------------------------- |
| Library        | `~/.local-skills/skills/<name>`       | Source of truth for installed skills               |
| Library config | `~/.local-skills/config.json`         | Default agents, version 1                          |
| Project        | `<project>/.agents/skills/<name>`     | Found by walking up for `.git` or `.agents/skills` |
| Claude Code    | `~/.claude/skills/<name>`             | Agent folder                                       |
| Codex          | `~/.codex/skills/<name>`              | Agent folder                                       |
| Antigravity    | `~/.gemini/antigravity/skills/<name>` | Agent folder                                       |
| Shared agents  | `~/.agents/skills/<name>`             | Agent folder, opt-in with `--agent agents`         |

A skill is a folder with a `SKILL.md`:

```markdown
---
name: release-notes
description: Write release notes from git history and merged pull requests
---

# Release Notes

## When to use

Use when the user asks for release notes or a summary of what shipped.
```

`name` must use lowercase letters, digits and single hyphens (max 64 characters) and must match the
folder name. `description` is required (max 1024 characters). Support files next to `SKILL.md` are
copied and linked with the skill.

Default link agents are `claude`, `codex` and `antigravity`. Change them in
`~/.local-skills/config.json`:

```json
{
  "version": 1,
  "agents": ["claude", "codex"]
}
```

`LOCAL_SKILLS_AGENTS=claude,codex` sets the default when no config file exists. `LOCAL_SKILLS_HOME`
changes the library folder. `LOCAL_SKILLS_AGENT_ROOT` changes the home folder that holds the agent
folders (used by tests and sandboxes).

## Commands

| Command                           | What it does                                                        |
| --------------------------------- | ------------------------------------------------------------------- |
| `new <name>` (`create`)           | Create a skill with valid frontmatter in the library                |
| `list` (`ls`)                     | List skills in the library, project and agent folders with links    |
| `show <name>` (`info`)            | Show details, link state and `SKILL.md` (`--raw` for the file only) |
| `validate [name\|path]` (`check`) | Validate one skill, a folder, or every discovered skill             |
| `add <source>` (`install`)        | Copy a skill or repo skills into the library and link them          |
| `link <name>`                     | Symlink a library skill into agent folders and/or the project       |
| `unlink <name>`                   | Remove those links; the library copy stays                          |
| `remove <name>` (`rm`)            | Delete the library copy and the links that point to it              |
| `progressive-load`                | Print the frontmatter of every valid skill as JSON (for agents)     |
| `skill path <name>`               | Print the folder (or `SKILL.md` with `--file`) of one skill         |
| `gui`                             | Serve the local web UI on `127.0.0.1`                               |
| `help <command>`                  | Command help generated from the command definitions                 |

Run `local-skills help <command>` for options and examples. All commands accept:

| Option                        | Meaning                                               |
| ----------------------------- | ----------------------------------------------------- |
| `--json`                      | Machine-readable output on every data command         |
| `-q, --quiet`                 | Suppress informational notes                          |
| `--color` / `--no-color`      | ANSI colors; also honors `NO_COLOR` and `FORCE_COLOR` |
| `--home <dir>`                | Library folder (default `~/.local-skills`)            |
| `--root <dir>`                | Project root for project skills                       |
| `--agent-root <dir>`          | Home folder that contains the agent folders           |
| `-h, --help`, `-v, --version` | Help and version; work with no skills present         |

Examples:

```bash
local-skills add https://github.com/owner/repo/tree/main/skills/release-notes
local-skills add ./repo --path skills/release-notes --ref main
local-skills link release-notes --all
local-skills link release-notes --project
local-skills unlink release-notes --agent codex
local-skills validate ./my-skill --json
local-skills show release-notes --json
```

`link` and `unlink` never overwrite a real folder in an agent slot unless you pass `--force`. `link`
checks every target before it changes anything, so a conflict leaves no half-linked state.

## Exit codes

| Code | Meaning                                                                              |
| ---- | ------------------------------------------------------------------------------------ |
| 0    | Success                                                                              |
| 1    | Usage error: unknown command or option, missing argument, unknown `skill` subcommand |
| 2    | Config error: invalid `~/.local-skills/config.json` or `LOCAL_SKILLS_AGENTS`         |
| 3    | Not found: unknown skill, source path or validation path                             |
| 4    | State error: invalid skill, name conflict, unsafe overwrite, failed validation       |
| 5    | IO or permission error                                                               |

## For agents

This repo ships an agent skill at
[`.agents/skills/local-skills-cli/SKILL.md`](.agents/skills/local-skills-cli/SKILL.md). Copy it into
an agent folder, or install it from the repo:

```bash
local-skills add https://github.com/aadilmallick/local-skills-cli/tree/main/.agents/skills/local-skills-cli
local-skills link local-skills-cli --agent claude --agent codex
```

Agents then discover and load skills in two steps:

```bash
# 1. Tier 1: frontmatter of every valid skill, as JSON (always JSON)
local-skills progressive-load
# 2. Tier 2: read only the skill that fits
local-skills skill path release-notes         # folder path
local-skills skill path release-notes --file  # path to SKILL.md
local-skills show release-notes               # metadata + SKILL.md text
```

`progressive-load --all` also includes invalid skills with their `errors`.

## GUI

```bash
local-skills gui            # pick a free port, print URL with a one-time token
local-skills gui --port 4310
```

The page lets you list skills, read `SKILL.md`, create a skill, add a folder or git repo, validate,
tick agent and project targets to link or unlink, set default agents, and remove a skill.

The server binds to `127.0.0.1` only. Each request must match the `Host`, `Origin` and the token in
the URL fragment. The page has a strict Content-Security-Policy and loads no external resources. See
[docs/gui.md](docs/gui.md).

## SDK

The CLI and the GUI share one typed core (`src/sdk.ts`):

```ts
import { SkillsStore } from "./src/sdk.ts";

const store = await SkillsStore.create(); // discovers library, project and agent dirs
const skills = await store.listSkills(); // SkillRecord[]
await store.addSkills({ source: "./my-skill" }); // copies + links to default agents
await store.linkSkill("my-skill", { project: true });
const detail = await store.getSkillDetail("my-skill"); // includes raw SKILL.md
```

## Documentation

- [docs/commands.md](docs/commands.md) — full command reference and JSON shapes
- [docs/architecture.md](docs/architecture.md) — code layout, data model, GUI security model
- [docs/gui.md](docs/gui.md) — GUI API actions and browser test notes
- [docs/releasing.md](docs/releasing.md) — maintainer runbook: tag, verify, tap, pages, video
- [AGENTS.md](AGENTS.md) — notes for coding agents working in this repo
- [CHANGELOG.md](CHANGELOG.md) — release history
- [LAUNCH.md](LAUNCH.md) — launch links and verification log

## Development

```bash
deno task check      # type check main.ts and src/sdk.ts
deno lint
deno fmt --check
deno test -A         # unit, command, GUI and spawned end-to-end tests
deno task compile    # dist/local-skills
```

Layout: `main.ts` → `src/cli.ts` (dispatch) → one class per command in `src/commands/`. Domain logic
lives in `src/skill.ts` (parsing, validation) and `src/store.ts` (library, discovery, links). The
GUI is `src/gui.ts` (testable actions), `src/page.html` (single-file page) and `src/commands/gui.ts`
(HTTP server). `site/` is the static landing page; `video/` is the Remotion launch video.

The landing page is at https://aadilmallick.github.io/local-skills-cli/ and the launch video is
[site/video/launch.mp4](site/video/launch.mp4).

## Status

`v0.1.0` ships the CLI, agent skill, GUI, installers, six release targets, landing page and launch
video. Not done yet: a published Homebrew tap repo (the generated formula is attached to the
release) and an npm/JSR package.
