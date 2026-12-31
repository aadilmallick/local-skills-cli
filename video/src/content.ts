/**
 * Edit this file only. Layout, timing and the visual system live in Launch.tsx,
 * so the copy can change without touching animation code.
 */
export const content = {
  name: "local-skills",
  tagline: "One library for local agent skills.",
  problem: ["Every agent keeps", "its own copy of", "every skill."],
  problemNote: "Four folders. Four versions. One drifts.",
  commands: [
    {
      command: "local-skills add ./skills/release-notes",
      result: "✓ installed · linked: claude, codex, antigravity",
    },
    {
      command: "local-skills list",
      result: "release-notes   library   claude, codex, antigravity",
    },
    {
      command: "local-skills progressive-load",
      result: '{"name":"release-notes","description":"Write release notes…"}',
    },
    {
      command: "local-skills skill path release-notes",
      result: "~/.local-skills/skills/release-notes",
    },
  ],
  guiCommand: "local-skills gui",
  guiSkills: [
    { name: "release-notes", linked: [true, true, true, false], active: true },
    { name: "pr-review", linked: [true, true, true, false], active: false },
    { name: "changelog-writer", linked: [true, false, false, false], active: false },
    { name: "incident-brief", linked: [false, false, false, false], active: false },
  ],
  guarantees: [
    { icon: "◈", title: "One library", caption: "~/.local-skills/skills" },
    { icon: "↗", title: "Linked, not copied", caption: "symlinks into every agent" },
    { icon: "{}", title: "Agent-ready", caption: "progressive-load returns JSON" },
    { icon: "⌂", title: "Local only", caption: "no account, no upload" },
  ],
  install: "curl -fsSL https://raw.githubusercontent.com/aadilmallick/local-skills-cli/main/install.sh | sh",
  repo: "github.com/aadilmallick/local-skills-cli",
  site: "aadilmallick.github.io/local-skills-cli",
  version: "v0.1.0",
};
