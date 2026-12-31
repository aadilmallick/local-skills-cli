# Command reference

Run `local-skills help` or `local-skills help <command>` for generated help. This page adds the
behaviour and JSON shapes that scripts and agents depend on.

Global options: `--json`, `-q/--quiet`, `--color`/`--no-color`, `--home <dir>`, `--root <dir>`,
`--agent-root <dir>`, `-h/--help`, `-v/--version`.

## `new <name>` (alias `create`)

Creates `~/.local-skills/skills/<name>/SKILL.md` from a template.

| Option                 | Meaning                             |
| ---------------------- | ----------------------------------- |
| `--description <text>` | Frontmatter description             |
| `--force`              | Overwrite an existing library skill |

- Exit 4 for an invalid name or an existing skill without `--force`.
- `data`: `{ name, description, path }`.

## `list` (alias `ls`)

Scans the library, the project's `.agents/skills` and each agent folder. Groups folders by name,
with the library copy as the primary path when present.

- `data`: `{ home, library, project, defaults, skills: SkillRecord[] }`.

`SkillRecord`:

```json
{
  "name": "release-notes",
  "description": "Write release notes from git history",
  "valid": true,
  "errors": [],
  "warnings": [],
  "path": "/home/me/.local-skills/skills/release-notes",
  "origin": "library",
  "library": true,
  "project": true,
  "projectLink": "linked",
  "links": { "claude": "linked", "codex": "linked", "antigravity": "linked", "agents": "none" },
  "linkPaths": {
    "claude": "/home/me/.claude/skills/release-notes",
    "codex": "/home/me/.codex/skills/release-notes",
    "antigravity": "/home/me/.gemini/antigravity/skills/release-notes",
    "agents": null
  },
  "locations": [
    { "kind": "library", "agent": null, "path": "..." },
    { "kind": "agent", "agent": "claude", "path": "..." },
    { "kind": "project", "agent": null, "path": "..." }
  ]
}
```

Link states: `linked` = symlink/junction that resolves to the library copy, `copy` = a real folder
or a link to somewhere else, `none` = absent.

## `show <name>` (alias `info`)

Prints metadata, link states and the raw `SKILL.md`.

- `--raw`: print only the `SKILL.md` text.
- `data`: the `SkillRecord` plus `raw` and `body` (markdown after the frontmatter).
- Exit 3 when the name is unknown.

## `validate [name|path]` (alias `check`)

Validates one skill, a folder path, a `SKILL.md` path, or every discovered skill when no argument is
given.

Checks: folder exists, `SKILL.md` exists, frontmatter starts and ends with `---`, `name` is present,
`<= 64` characters and matches `^[a-z0-9]+(?:-[a-z0-9]+)*$`, `name` equals the folder name,
`description` is present and `<= 1024` characters. An empty body is a warning.

- Exit 4 when any skill is invalid, 3 when the path or name is unknown.
- `data`:
  `{ valid, checked, invalid, results: [{ name, path, valid, errors, warnings, description, frontmatterName, raw, body }] }`.

## `add <source>` (alias `install`)

Installs skills into the library. `<source>` can be:

- a local folder containing `SKILL.md`;
- a local folder with skill folders one level down, or under `skills/` or `.agents/skills/`;
- a local `SKILL.md` path;
- a git URL (`https://`, `http://`, `ssh://`, `git@`, `file://`), including
  `https://github.com/owner/repo/tree/<ref>/<subpath>`;
- GitHub shorthand `github.com/owner/repo`.

The skill is installed under its frontmatter `name`, regardless of the source folder name. Invalid
skills are rejected before anything is copied or linked.

| Option            | Meaning                                                 |
| ----------------- | ------------------------------------------------------- |
| `--path <subdir>` | Subfolder inside the source (rejects `..`)              |
| `--ref <git-ref>` | Branch, tag or commit for git sources                   |
| `--agent <agent>` | Link target (repeatable); defaults to configured agents |
| `--no-link`       | Install only, no links                                  |
| `--force`         | Replace an existing library skill                       |

Git sources need `git` on `PATH` and are cloned with `--depth 1` into a temp folder that is removed
afterwards. `.git` and symlinks inside the source are never copied.

- Exit 4 for an existing skill without `--force`, an invalid skill, or a failed clone; 3 when the
  source or its `SKILL.md` is missing.
- `data`:
  `{ source, installed: [{ name, description, path }], linked: { [name]: agent[] }, skipped: [{ name, target, reason }] }`.

A conflicting foreign folder in an agent slot is recorded in `skipped`; it is not replaced.

## `link <name>`

Creates symlinks (junctions on Windows, copies when links are not allowed) from agent folders to the
library copy. With no flags it uses the default agents. `--project` with no `--agent` and no `--all`
links only into `<project>/.agents/skills`. `--project` together with `--agent`/`--all` links to all
selected targets.

| Option            | Meaning                                                     |
| ----------------- | ----------------------------------------------------------- |
| `--agent <agent>` | `claude`, `codex`, `antigravity` or `agents` (repeatable)   |
| `--all`           | Every supported agent                                       |
| `--project`       | Also link into the project `.agents/skills`                 |
| `--force`         | Replace a folder or link that does not point at the library |

All targets are checked before any link is made. Exit 3 when the skill is not in the library, 4 when
the skill is invalid or a target conflicts.

- `data`: `{ name, path, linked: [{ target, path, status: "linked" | "already" | "copied" }] }`.

## `unlink <name>`

Removes links for the selected targets (same target flags as `link`). A real folder or a link to
another folder is refused unless `--force` is given. Idempotent: exit 0 with a note when nothing is
linked.

- `data`: `{ name, removed: [{ target, path }], notLinked: string[] }`.

## `remove <name>` (alias `rm`)

Removes a library skill and every agent or project symlink that points at it. Copies and skills that
are not in the library are left alone. Exit 3 when the skill is not in the library.

- `data`: `{ name, path, removedLinks: [{ target, path }] }`.

## `progressive-load`

Prints one JSON object with the frontmatter of every discovered skill. The output is always JSON,
with or without `--json`.

- Only valid skills are listed. `--all` adds invalid skills and their `errors`.
- `data` / stdout:
  `{ home, project, count, skills: [{ name, description, path, origin, valid, linked, errors? }] }`.

## `skill path <name>`

Prints the absolute path of the skill folder (`--file` prints `<folder>/SKILL.md`). The library copy
is preferred, then the project copy, then an agent copy.

- Exit 3 for an unknown skill, 1 for another subcommand or a missing name.
- `data`: `{ name, path, skillFile, valid, origin }`.

## `gui`

See [gui.md](gui.md). Options: `--port <port>` (default `0`, a free port). Prints
`http://127.0.0.1:<port>/#<token>` and keeps serving until stopped.

## `help` and `--version`

`local-skills help`, `local-skills help <command>`, `local-skills --help`, `local-skills --version`
work with no skills, no config and no TTY.
