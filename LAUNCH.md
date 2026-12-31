# Launch verification log

Date: 2026-12-31. Version: `0.1.0`.

This file records what was checked for the first release and how. Remote items are filled in as they
are verified.

## Local checks

| Check                    | Command                                                        | Result                                                                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format                   | `deno fmt --check`                                             | pass (41 files)                                                                                                                                                                                       |
| Lint                     | `deno lint`                                                    | pass (29 files, 0 problems)                                                                                                                                                                           |
| Typecheck                | `deno task check`                                              | pass (`main.ts`, `src/sdk.ts`)                                                                                                                                                                        |
| Tests                    | `deno test -A`                                                 | pass — 32 passed, 0 failed (unit, command, GUI, spawned E2E)                                                                                                                                          |
| Compile                  | `deno task compile`                                            | pass — `dist/local-skills --version` prints `local-skills 0.1.0`                                                                                                                                      |
| Installer syntax         | `sh -n install.sh`                                             | pass                                                                                                                                                                                                  |
| GUI in Chromium          | Playwright script against `local-skills gui` demo sandbox      | pass — create, validate, link, unlink, remove; 0 console errors; no mobile overflow                                                                                                                   |
| Landing page in Chromium | Playwright against local static server                         | pass — 1 `<h1>`, all 4 screenshots load, 3 copy buttons work (`Copied ✓`), video file served 200 (3,790,941 bytes), no horizontal overflow at 1440 px and 390 px, mobile menu opens, 0 console errors |
| Launch film              | `ffprobe` + full `ffmpeg -f null` decode                       | pass — H.264, 1920×1080, 30 fps, 1350 frames, 45.0 s, 3.8 MB, decodes without errors                                                                                                                  |
| Screenshots              | `site/screenshots/*.png` captured from a real Chromium session | pass — viewed                                                                                                                                                                                         |

Notes:

- The sandbox Chromium build has no H.264 decoder, so in-browser playback of `launch.mp4` is checked
  with `ffmpeg` instead. Playback in Chrome, Firefox and Safari is not verified here.
- Windows and macOS binaries are built by the release workflow. They are not run here (Linux x86_64
  only).

## Remote status

The remote `main` branch of https://github.com/aadilmallick/local-skills-cli is **not published**
yet. It holds one seed commit (`.github/bootstrap.yml`) from the publish attempt; it must be
replaced by a force push of the real tree. No tag, release or Pages site exists yet.

## Handover

Run these commands from a copy of the project folder, on a machine with Git and a GitHub login
(`gh auth login`, or a token in the credential helper):

```bash
# 0. If the copy has no usable .git folder (for example after a download), start a fresh repo.
git init -b main

# 1. Commit the tree and replace the seed commit on GitHub.
git add -A
git commit -m "feat: local-skills 0.1.0"
git remote add origin https://github.com/aadilmallick/local-skills-cli.git   # if missing
git push --force -u origin main

# 2. Tag to start the release workflow (six binaries, SHA256SUMS, local-skills.rb).
git tag v0.1.0
git push origin v0.1.0

# 3. Enable GitHub Pages with Source = GitHub Actions (Settings → Pages), or:
gh api -X POST repos/aadilmallick/local-skills-cli/pages -f build_type=workflow

# 4. Check CI, the release and the site.
gh run list --repo aadilmallick/local-skills-cli --limit 10
curl -fsS -o /dev/null -w "%{http_code}\n" https://aadilmallick.github.io/local-skills-cli/

# 5. Optional: install from the published release into a scratch folder.
LOCAL_SKILLS_VERSION=0.1.0 INSTALL_DIR=/tmp/local-skills-bin \
  sh -c 'curl -fsSL https://raw.githubusercontent.com/aadilmallick/local-skills-cli/main/install.sh | sh'
/tmp/local-skills-bin/local-skills --version
```

After the install check, run `local-skills gui`, open the printed URL, and confirm the page shows
the demo-free empty library. Do not commit `video/node_modules/`, `video/out/`, `dist/` or
`scripts/media/node_modules/`; `.gitignore` excludes them.

The optional Homebrew tap repo `aadilmallick/homebrew-local-skills-cli` does not exist yet. Create
it, copy `local-skills.rb` from the release assets into it, and the `brew tap` line on the landing
page starts to work.

To refresh the screenshots and launch film later, run the **Build landing page media** workflow
(`.github/workflows/media.yml`, `workflow_dispatch`); it renders the film, captures the screenshots
and commits them under `site/`.
