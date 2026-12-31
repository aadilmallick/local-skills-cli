# GUI

`local-skills gui [--port <port>]` serves a local web page for the library. It is built in the same
spirit as the openenv CLI GUI: one embedded HTML file, a local-only server, a one-time token, a
strict CSP, and testable document-level actions behind a thin HTTP handler.

```bash
local-skills gui
# http://127.0.0.1:43110/#d4c1...  (open this URL; the token is required)
```

## What the page does

- Left sidebar: every discovered skill with origin chip, link dots and description; **New skill**
  and **Add skill** forms; **Default agents** checkboxes.
- Main panel for the selected skill: name, origin, validation badge, errors/warnings, folder and
  locations, link rows for Claude Code, Codex, Antigravity, Shared `.agents` and the project
  `.agents/skills` folder with a checkbox and state chip each, **Link checked**, **Unlink checked**,
  **Validate**, **Remove skill**, and the raw `SKILL.md`.
- Skills that are not in the library (project-only or agent-only) can be viewed and validated;
  link/unlink/remove are disabled with a note to add them to the library first.

## HTTP API

`GET /` returns the page. `POST /` accepts JSON and requires:

- `Host` header equal to the listening `127.0.0.1:<port>`;
- `Origin` header equal to `http://127.0.0.1:<port>`;
- `Authorization` header equal to the token printed in the URL fragment.

Requests are serialized (one at a time). Errors return status 400 with `{ "error": "<message>" }`.
Success returns the action result as JSON.

| Action      | Body                                            | Result                                                             |
| ----------- | ----------------------------------------------- | ------------------------------------------------------------------ |
| `state`     | `{}`                                            | `{ home, library, project, configPath, agents, defaults, skills }` |
| `show`      | `{ name }`                                      | `SkillRecord` + `raw`, `body`                                      |
| `validate`  | `{ name? }`                                     | `{ valid, results }`                                               |
| `new`       | `{ name, description? }`                        | `{ name, description, path }`                                      |
| `add`       | `{ source, path?, ref?, noLink?, agents? }`     | `AddResult`                                                        |
| `link`      | `{ name, agents: AgentId[], project: boolean }` | `LinkResult`                                                       |
| `unlink`    | `{ name, agents: AgentId[], project: boolean }` | `UnlinkResult`                                                     |
| `remove`    | `{ name }`                                      | `RemoveResult`                                                     |
| `setAgents` | `{ agents: AgentId[] }`                         | `{ defaults }`                                                     |

The GUI never uses `force`: a real folder in an agent slot is reported as a conflict, not replaced.

## Server implementation

`src/commands/gui.ts` imports `src/page.html` as text and serves it from `Deno.serve`. `onListen`
prints the URL with the token. The handler checks host, path, method, origin and token before
parsing JSON. Response headers include `Content-Security-Policy`, `Referrer-Policy: no-referrer`,
`Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

Actions live in `src/gui.ts` (`guiAction`, `guiState`, `guiShow`, `guiValidate`, `guiLink`,
`guiUnlink`, `guiAdd`, `guiNew`, `guiRemove`, `guiSetAgents`) and call the same `SkillsStore`
methods as the CLI.

## Tests

- `tests/gui_test.ts` covers every action, error paths, foreign-folder conflicts, and a spawned
  server test for the 403 checks (missing token, wrong token, wrong origin) and API calls.
- A Chromium/Playwright pass (not part of `deno test`) checked: load, skill selection, create →
  validate → remove through the forms, link/unlink through the checkboxes, add-form screenshot,
  narrow viewport (420px, no horizontal overflow) and zero console errors. That pass produced
  `site/screenshots/gui-overview.png`, `gui-detail.png` and `gui-add.png`.
- Post-change browser checks were run against a demo sandbox (`--home`, `--agent-root`, `--root`) so
  no real agent folder was touched.
