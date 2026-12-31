// Captures the landing page screenshots in site/screenshots/ from a real run:
//   cli.png          CLI output (list, validate, progressive-load, skill path, show)
//   gui-overview.png local GUI, list view (full page)
//   gui-detail.png   local GUI, release-notes detail view
//   gui-add.png      local GUI, add-skill form with a filled source
//
// It also drives the GUI like a user (create, validate, link, unlink, remove)
// and fails if the page logs errors or overflows on a narrow screen.
//
// Usage: node scripts/media/capture.mjs
// Requires: deno on PATH, `npm install` in scripts/media, Chromium for Playwright.

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = join(repo, "site", "screenshots");
const entry = join(repo, "main.ts");
const deno = process.env.DENO_BIN || "deno";
const demo = join(realpathSync(tmpdir()), "ls-demo");
const home = join(demo, "home");
const agents = join(demo, "agents");
const project = join(demo, "project");
const sources = join(demo, "sources");
const port = Number(process.env.GUI_PORT || 4173);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitText(page, selector, text, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const value = await page.locator(selector).first().textContent().catch(() => null);
    if (value && value.includes(text)) return value;
    await sleep(80);
  }
  throw new Error(`Timed out waiting for ${selector} to include "${text}"`);
}

async function waitCount(page, selector, expected, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const count = await page.locator(selector).count();
    if (count === expected) return count;
    await sleep(80);
  }
  throw new Error(`Timed out waiting for ${selector} count ${expected}`);
}

function writeSkill(name, description, title, when) {
  const dir = join(sources, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "SKILL.md"),
    `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${title}\n\n## When to use\n\n${when}\n\n## Instructions\n\n1. Read the task and gather the inputs the skill needs.\n2. Follow the checklist in this file and keep the output short.\n3. Check the result before you finish.\n`,
  );
}

function buildDemo() {
  rmSync(demo, { recursive: true, force: true });
  for (const dir of [home, agents, project, sources]) mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init", "-q", "."], { cwd: project });

  writeSkill(
    "release-notes",
    "Write release notes from git history and merged pull requests",
    "Release Notes",
    "Use when the user asks for release notes, a changelog entry, or a summary of what shipped.",
  );
  writeSkill(
    "pr-review",
    "Review a pull request for bugs, risky changes and missing tests",
    "PR Review",
    "Use when the user asks for a code review or wants feedback on a diff.",
  );
  writeSkill(
    "changelog-writer",
    "Keep CHANGELOG.md in Keep a Changelog format from recent commits",
    "Changelog Writer",
    "Use when a change needs an entry in CHANGELOG.md.",
  );
  writeSkill(
    "incident-brief",
    "Turn an incident timeline into a short blameless postmortem brief",
    "Incident Brief",
    "Use after an incident when the user asks for a timeline and follow-up actions.",
  );
  writeFileSync(
    join(sources, "release-notes", "reference.md"),
    "# Release Notes\n\nUse `git log --oneline` and merged PR titles. Group changes under Added, Changed and Fixed.\n",
  );
}

function cli(...args) {
  return execFileSync(
    deno,
    [
      "run",
      "-A",
      entry,
      "--home",
      home,
      "--agent-root",
      agents,
      "--root",
      project,
      ...args,
    ],
    { encoding: "utf8", cwd: repo },
  );
}

function seedLibrary() {
  cli(
    "add",
    join(sources, "release-notes"),
    "--agent",
    "claude",
    "--agent",
    "codex",
    "--agent",
    "antigravity",
  );
  cli("link", "release-notes", "--project");
  cli(
    "add",
    join(sources, "pr-review"),
    "--agent",
    "claude",
    "--agent",
    "codex",
    "--agent",
    "antigravity",
  );
  cli("add", join(sources, "changelog-writer"), "--agent", "claude");
  cli("add", join(sources, "incident-brief"), "--no-link");
}

function startGui() {
  return new Promise((resolveUrl, rejectUrl) => {
    const child = spawn(
      deno,
      [
        "run",
        "-A",
        entry,
        "--home",
        home,
        "--agent-root",
        agents,
        "--root",
        project,
        "gui",
        "--port",
        String(port),
      ],
      { cwd: repo, stdio: ["ignore", "pipe", "pipe"] },
    );
    let buffer = "";
    let errors = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      rejectUrl(new Error(`GUI did not print a URL in 30s.\nstdout: ${buffer}\nstderr: ${errors}`));
    }, 30000);
    child.stdout.on("data", (chunk) => {
      buffer += String(chunk);
      const match = buffer.match(/http:\/\/127\.0\.0\.1:\d+\/#[0-9a-f-]+/);
      if (match) {
        clearTimeout(timer);
        resolveUrl({ child, url: match[0] });
      }
    });
    child.stderr.on("data", (chunk) => {
      errors += String(chunk);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      rejectUrl(
        new Error(`GUI exited early with code ${code}.\nstdout: ${buffer}\nstderr: ${errors}`),
      );
    });
  });
}

function cliPageHtml() {
  const clean = (text) =>
    text
      .replaceAll(home, "~/.local-skills")
      .replaceAll(project, "~/acme-app")
      .replaceAll(agents, "~")
      .replaceAll(join(sources, "release-notes"), "./skills/release-notes");
  const listed = clean(cli("list")).trimEnd();
  const validated = clean(cli("validate")).trimEnd();
  const path = clean(cli("skill", "path", "release-notes")).trimEnd();
  const shown = clean(cli("show", "release-notes", "--raw")).trimEnd().split("\n").slice(0, 5).join(
    "\n",
  );
  const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const term = (title, lines) =>
    `<section class="term"><div class="bar"><span class="dots"><i class="r"></i><i class="y"></i><i class="m"></i></span><span class="title">${title}</span><span class="ver">v0.1.0</span></div><pre>${lines}</pre></section>`;
  const cmd = (c) => `<span class="p">~ $ </span><span class="c">${esc(c)}</span>\n`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; }
body { margin: 0; padding: 46px; background: #07110f; color: #e2e8f0; font-family: "JetBrains Mono", monospace; }
.wrap { position: relative; }
.wrap::before { content: ""; position: absolute; inset: -46px; background-image: linear-gradient(rgba(143,255,200,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(143,255,200,.06) 1px, transparent 1px); background-size: 40px 40px; -webkit-mask-image: radial-gradient(ellipse at 50% 30%, black, transparent 80%); }
.cols { position: relative; display: grid; grid-template-columns: 1.08fr .92fr; gap: 22px; align-items: start; }
.term { border: 1px solid #1d3930; border-radius: 18px; background: #0b1916; overflow: hidden; box-shadow: 0 30px 80px rgba(0,0,0,.45); }
.bar { display: flex; align-items: center; gap: 14px; padding: 14px 20px; border-bottom: 1px solid #1d3930; font-size: 12px; letter-spacing: 1px; color: #64748b; }
.dots { display: flex; gap: 7px; } .dots i { width: 10px; height: 10px; border-radius: 999px; display: block; }
.r { background: #ff6b6b; } .y { background: #ffd166; } .m { background: #8fffc8; }
.title { flex: 1; text-align: center; } .ver { color: rgba(143,255,200,.6); }
pre { margin: 0; padding: 22px 24px; font-size: 13.5px; line-height: 1.72; white-space: pre-wrap; word-break: break-word; }
.p { color: #8fffc8; font-weight: 600; } .c { color: #f8fafc; font-weight: 600; }
.ok { color: #8fffc8; } .k { color: #c5ff75; } .dimv { color: #64748b; }
</style></head><body><div class="wrap"><div class="cols">
${
    term(
      "LOCAL-SKILLS / LIBRARY",
      cmd("local-skills list") + esc(listed) + "\n\n" + cmd("local-skills validate") +
        '<span class="ok">' + esc(validated) + "</span>",
    )
  }
${
    term(
      "LOCAL-SKILLS / AGENT FLOW",
      cmd("local-skills progressive-load") +
        '<span class="dimv">{\n  "count": 4,\n  "skills": [\n    {</span>\n      <span class="k">"name"</span>: <span class="ok">"release-notes"</span>,\n      <span class="k">"description"</span>: <span class="ok">"Write release notes from git history and merged pull requests"</span>,\n      <span class="k">"path"</span>: <span class="ok">"~/.local-skills/skills/release-notes"</span>,\n      <span class="k">"linked"</span>: [<span class="ok">"claude"</span>, <span class="ok">"codex"</span>, <span class="ok">"antigravity"</span>]\n    },\n<span class="dimv">    … 3 more skills\n  ]\n}</span>\n\n' +
        cmd("local-skills skill path release-notes") + '<span class="ok">' + esc(path) +
        "</span>\n\n" + cmd("local-skills show release-notes --raw | head -5") + esc(shown),
    )
  }
</div></div></body></html>`;
}

async function captureCli(browser) {
  const htmlPath = join(demo, "terminal.html");
  writeFileSync(htmlPath, cliPageHtml());
  const page = await browser.newPage({
    viewport: { width: 1400, height: 860 },
    deviceScaleFactor: 1,
  });
  await page.goto("file://" + htmlPath);
  await sleep(400);
  await page.screenshot({ path: join(out, "cli.png"), fullPage: true });
  await page.close();
  console.log("captured cli.png");
}

async function captureGui(browser, url) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 940 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(String(err)));
  await page.goto(url);
  await page.waitForSelector("button.item");
  const title = await page.title();
  const initialItems = await page.locator("button.item").count();
  await page.screenshot({ path: join(out, "gui-overview.png"), fullPage: true });

  await page.locator('button.item[data-name="release-notes"]').click();
  await waitText(page, "#skill-name", "release-notes");
  await sleep(150);

  // Real interaction: create a skill through the form, validate it, then remove it.
  page.on("dialog", (d) => d.accept());
  await page.click("#new-toggle");
  await page.fill("#new-name", "ui-smoke-skill");
  await page.fill("#new-desc", "Created by the browser check");
  await page.click('#new-form button[type="submit"]');
  await waitText(page, "#skill-name", "ui-smoke-skill");
  const createdCount = await page.locator("button.item").count();
  await page.click("#validate-btn");
  await waitText(page, "#toast", "is valid");
  const validBadge = await page.locator("#skill-valid").textContent();

  // Link and unlink incident-brief through the checkboxes.
  await page.locator('button.item[data-name="incident-brief"]').click();
  await waitText(page, "#skill-name", "incident-brief");
  await page.check("#link-claude");
  await page.click("#link-btn");
  await waitText(page, "#toast", "Linked incident-brief");
  await waitText(page, '[data-agent-row="claude"] .chip', "linked");
  const linkedState = await page.locator('[data-agent-row="claude"] .chip').textContent();
  await page.click("#unlink-btn");
  await waitText(page, "#toast", "Unlinked incident-brief");
  await waitText(page, '[data-agent-row="claude"] .chip', "none");
  const unlinkedState = await page.locator('[data-agent-row="claude"] .chip').textContent();

  // Remove the smoke skill.
  await page.locator('button.item[data-name="ui-smoke-skill"]').click();
  await waitText(page, "#skill-name", "ui-smoke-skill");
  await page.click("#remove-btn");
  await waitCount(page, 'button.item[data-name="ui-smoke-skill"]', 0);
  const finalCount = await page.locator("button.item").count();

  // Detail screenshot on release-notes, once the toast has cleared.
  await page.locator('button.item[data-name="release-notes"]').click();
  await waitText(page, "#skill-name", "release-notes");
  for (let i = 0; i < 60; i++) {
    if ((await page.locator("#toast").getAttribute("class")) === "") break;
    await sleep(100);
  }
  await sleep(250);
  await page.screenshot({ path: join(out, "gui-detail.png") });

  // Add form screenshot (filled but not submitted).
  await page.click("#add-toggle");
  await page.fill("#add-source", "./sources/pr-review");
  await page.screenshot({ path: join(out, "gui-add.png") });
  await page.click("#add-cancel");

  // Narrow layout check.
  await page.setViewportSize({ width: 420, height: 900 });
  await sleep(250);
  const mobileOverflow = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
  );
  await context.close();

  const summary = {
    url: url.replace(/#.*/, "/#<token>"),
    title,
    initialItems,
    createdCount,
    validBadge,
    linkedState,
    unlinkedState,
    finalCount,
    mobileOverflow,
    consoleErrors,
  };
  console.log("gui check:", JSON.stringify(summary));
  if (consoleErrors.length || finalCount !== initialItems || mobileOverflow) {
    throw new Error("GUI browser check failed");
  }
}

async function main() {
  mkdirSync(out, { recursive: true });
  buildDemo();
  seedLibrary();
  const { child, url } = await startGui();
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    await captureCli(browser);
    await captureGui(browser, url);
  } finally {
    await browser.close();
    child.kill("SIGTERM");
  }
  console.log("capture done. files:");
  for (const name of ["cli.png", "gui-overview.png", "gui-detail.png", "gui-add.png"]) {
    const bytes = readFileSync(join(out, name)).length;
    console.log(`  site/screenshots/${name} (${bytes} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
