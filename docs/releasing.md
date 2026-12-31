# Releasing

Maintainer runbook for `local-skills`.

## Version bump

One version string lives in `deno.json`; `src/version.ts` mirrors it and a test asserts equality.

1. Update `deno.json` `version`, `src/version.ts` `VERSION`, and `CHANGELOG.md`.
2. Run the full gate:

```bash
deno fmt --check
deno lint
deno task check
deno test -A
```

3. Commit and push `main`. CI (`.github/workflows/ci.yml`) runs the same gate plus a native compile
   smoke test.

## Tag and release

```bash
git tag -a v0.1.0 -m "v0.1.0"
git push origin v0.1.0
```

Pushing a `v*` tag runs `.github/workflows/release.yml`:

1. **test**: fmt, lint, typecheck, tests.
2. **build**: six targets on `ubuntu-latest` with `deno compile`:
   `local-skills-{linux,macos}-{x86_64,aarch64}` and `local-skills-windows-{x86_64,aarch64}.exe`.
   Only the native Linux x86_64 binary is smoke tested on the runner; the others are verified by
   checksum and by real-machine installs.
3. **release** (tags only): downloads the artifacts, runs
   `sh scripts/generate_homebrew_formula.sh "$GITHUB_REF_NAME" release-assets release-assets`
   (writes `SHA256SUMS` and `local-skills.rb`), then publishes the GitHub release with all eight
   assets via `softprops/action-gh-release@v2`.

Do not move a tag once a release exists; ship a patch release instead. If the workflow fails before
any release is published, delete the tag, fix, and re-tag.

## Verify the release

Use the published artifacts, never a local build:

```bash
# POSIX installer against the real release
LOCAL_SKILLS_VERSION=0.1.0 INSTALL_DIR=/tmp/local-skills-bin \
  sh -c 'curl -fsSL https://raw.githubusercontent.com/aadilmallick/local-skills-cli/main/install.sh | sh'
/tmp/local-skills-bin/local-skills --version   # must print local-skills 0.1.0

# checksum of a direct asset download
curl -fsSL -o /tmp/SHA256SUMS https://github.com/aadilmallick/local-skills-cli/releases/download/v0.1.0/SHA256SUMS
curl -fsSL -o /tmp/local-skills-linux-x86_64 \
  https://github.com/aadilmallick/local-skills-cli/releases/download/v0.1.0/local-skills-linux-x86_64
(cd /tmp && sha256sum -c SHA256SUMS --ignore-missing)

# release assets
curl -fsSL https://api.github.com/repos/aadilmallick/local-skills-cli/releases/tags/v0.1.0 \
  | grep -E '"name"|browser_download_url'
```

Windows: run the PowerShell installer in a Windows shell:

```powershell
irm https://raw.githubusercontent.com/aadilmallick/local-skills-cli/main/install.ps1 | iex
local-skills --version
```

## Homebrew tap (not yet published)

The release attaches the generated `local-skills.rb`. To publish the tap:

1. Create the repo `aadilmallick/homebrew-local-skills-cli` (public).
2. Add the formula as `Formula/local-skills.rb` (copy from the release asset).
3. Users install with:

```bash
brew tap aadilmallick/local-skills-cli
brew trust aadilmallick/local-skills-cli   # required for third-party taps
brew install local-skills
```

The formula pins `releases/download/v<version>/<asset>` URLs and SHA-256 checksums from the
published binaries, not `latest`. Once the tap exists, update the README, landing page and release
notes.

## Landing page

`.github/workflows/pages.yml` deploys `site/` to GitHub Pages on pushes to `main` that touch
`site/`.

- One-time: repo Settings → Pages → Source = GitHub Actions (or `gh api` with
  `build_type=workflow`).
- URL: https://aadilmallick.github.io/local-skills-cli/
- Verify:
  `curl -fsS -o /dev/null -w "%{http_code}\n" https://aadilmallick.github.io/local-skills-cli/` and
  check the HTML contains the install command.

Screenshots in `site/screenshots/` are captured with Chromium/Playwright against a demo sandbox
(`local-skills gui` with `--home`, `--agent-root`, `--root`). The CLI screenshot is rendered from
real command output (`list`, `validate`, `progressive-load`, `skill path`, `show --raw`) with
representative home paths. Refresh them after UI or output changes.

## Launch video

```bash
cd video
npm ci
npx tsc --noEmit
npx remotion render Launch out/launch.mp4   # 1920x1080, 30fps, 1350 frames = 45s
ffprobe -v error -show_entries format=duration:stream=width,height,r_frame_rate \
  -of default=nw=1 out/launch.mp4
cp out/launch.mp4 ../site/video/launch.mp4
```

The landing page plays `site/video/launch.mp4` in a `<video>` element. Keep the rendered file small
enough for the repo; the source composition is `video/src/`.

## Uninstall

```bash
rm -f ~/.local/bin/local-skills                    # curl installer
rm -rf "$LOCALAPPDATA/local-skills"               # PowerShell installer
brew uninstall local-skills && brew untap aadilmallick/local-skills-cli
rm -rf ~/.local-skills                            # library and config
```
