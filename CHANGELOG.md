# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-31

### Added

- `local-skills` CLI for managing local agent skills (`SKILL.md` folders).
- Commands: `new`, `list`, `show`, `validate`, `add`, `link`, `unlink`, `remove`,
  `progressive-load`, `skill path`, and `gui`.
- Skill discovery across the library (`~/.local-skills`), project `.agents/skills`, and the agent
  folders for Claude Code, Codex, Antigravity and shared `.agents`.
- Symlinked agent links on Linux and macOS, junctions or copies on Windows.
- Local web GUI served on `127.0.0.1` with a one-time token.
- Agent skill (`local-skills-cli`) with progressive loading through JSON frontmatter.
- POSIX and PowerShell installers, Homebrew formula generation, and six compiled targets.
- CI, release workflow, GitHub Pages landing page and Remotion launch video.

[0.1.0]: https://github.com/aadilmallick/local-skills-cli/releases/tag/v0.1.0
