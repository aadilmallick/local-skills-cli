---
name: local-skills-cli
description: Discover, read and manage the user's local agent skills with the local-skills CLI. Use when the user asks which skills exist on this machine, wants to use or inspect a local skill, or asks to create, add, link, validate or remove a skill. Loads skill frontmatter first with progressive-load, then reads only the skill that fits the task.
---

# local-skills-cli

`local-skills` manages skills that live on this machine: a library in `~/.local-skills/skills`,
the project's `.agents/skills`, and each agent's own skills folder.

## Golden rules

- Use the CLI. Do not scan `~/.claude/skills`, `~/.codex/skills` or the library by hand — links make
  the same skill appear in several folders.
- Load in two steps. Run `local-skills progressive-load` first. Read the full `SKILL.md` of only the
  skill you pick.
- Pick a skill by `name`, never by guessing a path. Get the path with
  `local-skills skill path <name>`.
- Never edit or delete files inside the library directly. Use `new`, `add`, `link` and `remove`.
- Ask the user before `remove`, `unlink`, or `--force`. These change what other agents can see.
- Never link a skill into an agent folder the user did not ask for.

## Step 1 — discover

```bash
local-skills progressive-load
```

Prints one JSON object to stdout:

```json
{
  "home": "/home/me/.local-skills",
  "project": "/home/me/app",
  "count": 2,
  "skills": [
    {
      "name": "release-notes",
      "description": "Write release notes from git history",
      "path": "/home/me/.local-skills/skills/release-notes",
      "origin": "library",
      "valid": true,
      "linked": ["claude", "codex"]
    }
  ]
}
```

- Only valid skills are listed. Add `--all` to include invalid skills with their `errors`.
- `linked` lists the agents whose folder already contains the skill.
- `origin` is `library`, `project` or `agent`.

Use `name` and `description` to choose the skill that matches the user's task. If two skills look
similar, open both with `show` before you pick.

## Step 2 — load one skill

```bash
local-skills skill path <name>          # folder path
local-skills skill path <name> --file   # path to SKILL.md
local-skills show <name>                # metadata, links and SKILL.md text
```

Read the returned `SKILL.md`, then its supporting files from the same folder. Follow the chosen
skill's instructions.

`show <name> --json` returns `{ name, description, path, raw, body, valid, errors, links, ... }`.
`progressive-load` always prints JSON, even without `--json`.

## Managing skills

```bash
local-skills new <name> --description "What it does and when to use it"
local-skills add ./my-skill                       # local folder
local-skills add https://github.com/owner/repo    # installs every skill in the repo
local-skills add https://github.com/owner/repo/tree/main/skills/foo
local-skills add ./my-skill --agent claude        # link to selected agents
local-skills add ./my-skill --no-link             # library only
local-skills link <name> --agent claude --agent codex
local-skills link <name> --project                # project .agents/skills
local-skills unlink <name> --all
local-skills remove <name>
local-skills validate [name|path]
local-skills list --json
```

`add` copies the skill into the library and links it to the default agents unless `--no-link` is
given. `link` uses your default agents when no `--agent` flag is passed.

## Exit codes

| Code | Meaning |
| ---- | ------- |
| 0 | success |
| 1 | usage error: bad flag, missing argument, unknown command |
| 2 | config error: invalid `~/.local-skills/config.json` or environment value |
| 3 | not found: unknown skill or source path |
| 4 | state error: invalid skill, name conflict, unsafe overwrite, failed validation |
| 5 | IO or permission error |

## Troubleshooting

- `Skill "x" was not found` → run `local-skills progressive-load --all` and use the exact `name`.
- `frontmatter name ... does not match folder` → the folder and the `name` field must be equal.
  Fix the frontmatter, then run `local-skills validate <path>`.
- `already exists and does not link to the library` → another folder owns that agent slot. Show the
  conflict to the user. Use `--force` only with their permission.
- `No SKILL.md found` → point `add` at the folder that contains `SKILL.md`, or pass `--path`.
- Never invent skill names or paths. If discovery lists no matching skill, tell the user.
