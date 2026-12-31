import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mustRun, withSandbox, writeSkill } from "./helpers.ts";
import { VERSION } from "../src/version.ts";
import { SKILL_FILENAME } from "../src/skill.ts";

const AGENTS = ["claude", "codex", "antigravity", "agents"] as const;

Deno.test("version matches deno.json", async () => {
  const manifest = JSON.parse(await Deno.readTextFile("deno.json"));
  assertEquals(manifest.version, VERSION);
});

Deno.test("help and version work without any skill or config", async () => {
  await withSandbox(async ({ run }) => {
    const help = await mustRun(run, "help");
    assertStringIncludes(help.stdout, `local-skills ${VERSION}`);
    for (
      const command of [
        "new",
        "list",
        "show",
        "validate",
        "add",
        "link",
        "unlink",
        "remove",
        "progressive-load",
        "skill",
        "gui",
      ]
    ) {
      assertStringIncludes(help.stdout, command);
    }

    const legacyStyle = await mustRun(run, "--help");
    assertStringIncludes(legacyStyle.stdout, "Usage");

    const version = await mustRun(run, "--version");
    assertEquals(version.stdout.trim(), `local-skills ${VERSION}`);

    const newHelp = await mustRun(run, "help", "new");
    assertStringIncludes(newHelp.stdout, "--description");
    assertStringIncludes(newHelp.stdout, "local-skills new <name>");

    const linkHelp = await mustRun(run, "link", "--help");
    assertStringIncludes(linkHelp.stdout, "--agent");
    assertStringIncludes(linkHelp.stdout, "--project");

    const unknown = await run("help", "nope");
    assertEquals(unknown.code, 1);
    assertStringIncludes(unknown.stderr, 'unknown command "nope"');
  });
});

Deno.test("unknown commands, options and missing arguments exit 1", async () => {
  await withSandbox(async ({ run }) => {
    const unknown = await run("nope");
    assertEquals(unknown.code, 1);
    assertStringIncludes(unknown.stderr, 'unknown command "nope"');

    const badOption = await run("list", "--bogus");
    assertEquals(badOption.code, 1);
    assertStringIncludes(badOption.stderr, "Unknown option --bogus");

    const noName = await run("new");
    assertEquals(noName.code, 1);
    assertStringIncludes(noName.stderr, "Missing required argument <name>");

    const noSource = await run("add");
    assertEquals(noSource.code, 1);
    assertStringIncludes(noSource.stderr, "Missing required argument <source>");

    const badAgent = await run("link", "x", "--agent", "nobody");
    assertEquals(badAgent.code, 4);
    assertStringIncludes(badAgent.stderr, 'Unknown agent "nobody"');
  });
});

Deno.test("new creates a valid skill and refuses to clobber it", async () => {
  await withSandbox(async ({ home, run }) => {
    const created = await mustRun(
      run,
      "new",
      "release-notes",
      "--description",
      "Write release notes",
    );
    assertStringIncludes(created.stdout, "Created skill release-notes");
    const skillFile = join(home, "skills", "release-notes", SKILL_FILENAME);
    const text = await Deno.readTextFile(skillFile);
    assertStringIncludes(text, "name: release-notes");
    assertStringIncludes(text, "description: Write release notes");

    const again = await run("new", "release-notes");
    assertEquals(again.code, 4);
    assertStringIncludes(again.stderr, "already exists");

    const forced = await mustRun(
      run,
      "new",
      "release-notes",
      "--force",
      "--description",
      "New text",
    );
    assertStringIncludes(forced.stdout, "Created skill release-notes");
    assertStringIncludes(await Deno.readTextFile(skillFile), "description: New text");

    const badName = await run("new", "Bad Name");
    assertEquals(badName.code, 4);
    assertStringIncludes(badName.stderr, "Invalid skill name");

    const data = JSON.parse((await mustRun(run, "new", "json-skill", "--json")).stdout);
    assertEquals(data.name, "json-skill");
    assertEquals(data.path, join(home, "skills", "json-skill"));
  });
});

Deno.test("validate reports valid and invalid folders with exit code 4", async () => {
  await withSandbox(async ({ project, run }) => {
    const empty = await mustRun(run, "validate");
    assertStringIncludes(empty.stdout, "No skills found");

    await mustRun(run, "new", "good-skill");
    const good = await mustRun(run, "validate", "good-skill");
    assertStringIncludes(good.stdout, "✓ good-skill");
    assertStringIncludes(good.stdout, "1 skill(s) valid.");

    const broken = join(project, ".agents", "skills", "broken-skill");
    await Deno.mkdir(broken, { recursive: true });
    await Deno.writeTextFile(join(broken, SKILL_FILENAME), "---\nname: broken-skill\n---\nBody\n");

    const all = await run("validate");
    assertEquals(all.code, 4);
    assertStringIncludes(all.stdout, "✗ broken-skill");
    assertStringIncludes(all.stdout, "missing `description`");
    assertStringIncludes(all.stdout, "1 of 2 skill(s) invalid.");

    const data = JSON.parse((await run("validate", "--json")).stdout);
    assertFalse(data.valid);
    assertEquals(data.checked, 2);
    assertEquals(data.invalid, 1);

    const byPath = await run("validate", broken);
    assertEquals(byPath.code, 4);
    assertStringIncludes(byPath.stdout, "✗ broken-skill");
    const byFile = await run("validate", join(broken, SKILL_FILENAME), "--json");
    assertEquals(byFile.code, 4);

    const missing = await run("validate", "./nope");
    assertEquals(missing.code, 3);
    assertStringIncludes(missing.stderr, "Path not found");

    const unknownName = await run("validate", "no-such-skill");
    assertEquals(unknownName.code, 3);
  });
});

Deno.test("list shows library, project and agent skills with links", async () => {
  await withSandbox(async ({ project, home, agentsRoot, run }) => {
    const empty = await mustRun(run, "list");
    assertStringIncludes(empty.stdout, "No skills found");
    const emptyData = JSON.parse((await mustRun(run, "list", "--json")).stdout);
    assertEquals(emptyData.skills, []);

    await mustRun(run, "new", "alpha-skill", "--description", "First skill");
    await mustRun(run, "link", "alpha-skill", "--agent", "claude");
    await writeSkill(join(project, ".agents", "skills"), "project-skill", {
      description: "Lives in the project",
    });
    await writeSkill(join(agentsRoot, ".codex", "skills"), "native-skill", {
      description: "Lives in codex only",
    });

    const listing = await mustRun(run, "list");
    assertStringIncludes(listing.stdout, "alpha-skill");
    assertStringIncludes(listing.stdout, "library");
    assertStringIncludes(listing.stdout, "claude");
    assertStringIncludes(listing.stdout, "project-skill");
    assertStringIncludes(listing.stdout, "native-skill");

    const data = JSON.parse((await mustRun(run, "list", "--json")).stdout);
    assertEquals(data.home, home);
    assertEquals(data.skills.map((skill: { name: string }) => skill.name), [
      "alpha-skill",
      "native-skill",
      "project-skill",
    ]);
    const alpha = data.skills[0];
    assertEquals(alpha.origin, "library");
    assert(alpha.library);
    assertEquals(alpha.links.claude, "linked");
    assertEquals(alpha.links.codex, "none");
    assertEquals(alpha.linkPaths.claude, join(agentsRoot, ".claude", "skills", "alpha-skill"));
    const projectSkill = data.skills[2];
    assertEquals(projectSkill.origin, "project");
    assert(projectSkill.project);
    assertFalse(projectSkill.library);
    const native = data.skills[1];
    assertEquals(native.origin, "agent");
    assertEquals(native.links.codex, "copy");
  });
});

Deno.test("list discovers a project skill from a nested working directory", async () => {
  await withSandbox(async ({ project, run }) => {
    await Deno.mkdir(join(project, ".git"));
    await writeSkill(join(project, ".agents", "skills"), "root-skill");
    const nested = join(project, "packages", "app");
    await Deno.mkdir(nested, { recursive: true });
    const data = JSON.parse((await mustRun(run, "list", "--json", "--root", project)).stdout);
    assertEquals(data.skills.map((skill: { name: string }) => skill.name), ["root-skill"]);

    const { makeRunner } = await import("./helpers.ts");
    const rootRun = makeRunner(nested, join(project, "..", "home"), join(project, "..", "agents"));
    const fromNested = JSON.parse((await mustRun(rootRun, "list", "--json")).stdout);
    assertEquals(fromNested.project, project);
    assertEquals(fromNested.skills.length, 1);
  });
});

Deno.test("show prints details, links, raw SKILL.md and JSON", async () => {
  await withSandbox(async ({ run }) => {
    await mustRun(run, "new", "show-skill", "--description", "Show me");
    await mustRun(run, "link", "show-skill", "--agent", "claude");

    const text = await mustRun(run, "show", "show-skill");
    assertStringIncludes(text.stdout, "show-skill — Show me");
    assertStringIncludes(text.stdout, "origin: library");
    assertStringIncludes(text.stdout, "validation: valid");
    assertStringIncludes(text.stdout, "claude: linked");
    assertStringIncludes(text.stdout, "--- SKILL.md ---");

    const raw = await mustRun(run, "show", "show-skill", "--raw");
    assert(raw.stdout.startsWith("---\nname: show-skill"));

    const data = JSON.parse((await mustRun(run, "show", "show-skill", "--json")).stdout);
    assertEquals(data.name, "show-skill");
    assertEquals(data.description, "Show me");
    assertStringIncludes(data.raw, "name: show-skill");
    assertStringIncludes(data.body, "## When to use");

    const missing = await run("show", "ghost");
    assertEquals(missing.code, 3);
    assertStringIncludes(missing.stderr, 'Skill "ghost" was not found');
  });
});

Deno.test("add copies a local folder, links default agents, and is idempotent behind --force", async () => {
  await withSandbox(async ({ base, home, agentsRoot, run }) => {
    const source = await writeSkill(base, "local-skill", {
      description: "From a local folder",
      extraFile: "reference.md",
    });

    const added = await mustRun(run, "add", source);
    assertStringIncludes(added.stdout, "Installed local-skill");
    assertStringIncludes(added.stdout, "linked: claude, codex, antigravity");
    const target = join(home, "skills", "local-skill");
    assertStringIncludes(
      await Deno.readTextFile(join(target, SKILL_FILENAME)),
      "name: local-skill",
    );
    assertStringIncludes(await Deno.readTextFile(join(target, "reference.md")), "supporting file");

    for (const agent of ["claude", "codex", "antigravity"]) {
      const link = join(agentsRoot, ...linkDir(agent), "local-skill");
      assertEquals(await Deno.realPath(link), await Deno.realPath(target));
    }

    const conflict = await run("add", source);
    assertEquals(conflict.code, 4);
    assertStringIncludes(conflict.stderr, "already exists");

    const data = JSON.parse((await mustRun(run, "add", source, "--force", "--json")).stdout);
    assertEquals(data.installed[0].name, "local-skill");
    assertEquals(data.linked["local-skill"], ["claude", "codex", "antigravity"]);
  });
});

Deno.test("add supports --no-link, --agent and multi-skill repositories", async () => {
  await withSandbox(async ({ base, home, agentsRoot, run }) => {
    const repo = join(base, "multi");
    await writeSkill(join(repo, "skills"), "first-skill", { description: "One" });
    await writeSkill(join(repo, ".agents", "skills"), "second-skill", { description: "Two" });
    await Deno.mkdir(join(repo, ".git")); // copied folders skip .git
    await Deno.writeTextFile(join(repo, ".git", "HEAD"), "ignored");

    const noLink = await mustRun(run, "add", repo, "--no-link");
    assertStringIncludes(noLink.stdout, "Installed first-skill");
    assertStringIncludes(noLink.stdout, "Installed second-skill");
    assertStringIncludes(noLink.stdout, "linked: none (--no-link)");
    assertEquals(
      await Deno.stat(join(agentsRoot, ".claude", "skills", "first-skill")).then(
        () => true,
        () => false,
      ),
      false,
    );
    assertEquals(
      await Deno.stat(join(home, "skills", "first-skill", ".git")).then(
        () => true,
        () => false,
      ),
      false,
    );

    const single = await mustRun(
      run,
      "add",
      repo,
      "--path",
      "skills/first-skill",
      "--agent",
      "codex",
      "--force",
    );
    assertStringIncludes(single.stdout, "linked: codex");
    assertEquals(
      await Deno.stat(join(agentsRoot, ".claude", "skills", "first-skill")).then(
        () => true,
        () => false,
      ),
      false,
    );
    assertEquals(
      await Deno.realPath(join(agentsRoot, ".codex", "skills", "first-skill")),
      await Deno.realPath(join(home, "skills", "first-skill")),
    );

    const badSubpath = await run("add", repo, "--path", "../outside");
    assertEquals(badSubpath.code, 4);
    assertStringIncludes(badSubpath.stderr, "Invalid subfolder");

    const noSkill = join(base, "no-skills");
    await Deno.mkdir(noSkill);
    const none = await run("add", noSkill);
    assertEquals(none.code, 3);
    assertStringIncludes(none.stderr, "No SKILL.md found");

    const missing = await run("add", "./does-not-exist");
    assertEquals(missing.code, 3);
    assertStringIncludes(missing.stderr, "Source not found");
  });
});

Deno.test("add rejects invalid skills and leaves the library untouched", async () => {
  await withSandbox(async ({ base, home, run }) => {
    const bad = join(base, "bad-skill");
    await Deno.mkdir(bad);
    await Deno.writeTextFile(join(bad, SKILL_FILENAME), "---\nname: bad-skill\n---\nBody\n");
    const result = await run("add", bad);
    assertEquals(result.code, 4);
    assertStringIncludes(result.stderr, "is invalid");
    assertStringIncludes(result.stderr, "description");
    assertEquals(await Deno.stat(join(home, "skills")).then(() => true, () => false), false);
  });
});

Deno.test("add clones a git repository from a file URL", async () => {
  await withSandbox(async ({ base, home, run }) => {
    const repo = join(base, "git-repo");
    await writeSkill(join(repo, "skills"), "git-skill", { description: "From git" });
    const git = (...args: string[]) =>
      new Deno.Command("git", { cwd: repo, args, stdout: "null", stderr: "null" }).output();
    if (!(await git("init", "-q")).success) return; // git unavailable: skip
    await git("add", "-A");
    await git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "-q",
      "-m",
      "init",
    );

    const url = pathToFileURL(repo).href;
    const added = await mustRun(run, "add", url, "--no-link");
    assertStringIncludes(added.stdout, "Installed git-skill");
    assertEquals(
      await Deno.stat(join(home, "skills", "git-skill", SKILL_FILENAME)).then(
        () => true,
        () => false,
      ),
      true,
    );
  });
});

Deno.test("link and unlink manage symlinks and refuse foreign folders without --force", async () => {
  await withSandbox(async ({ project, home, agentsRoot, run }) => {
    await mustRun(run, "new", "link-skill");
    const unknown = await run("link", "ghost");
    assertEquals(unknown.code, 3);

    const linked = await mustRun(run, "link", "link-skill", "--agent", "claude", "--project");
    assertStringIncludes(linked.stdout, "Linked link-skill → claude");
    assertStringIncludes(linked.stdout, "Linked link-skill → project");
    const libraryPath = join(home, "skills", "link-skill");
    assertEquals(
      await Deno.realPath(join(agentsRoot, ".claude", "skills", "link-skill")),
      await Deno.realPath(libraryPath),
    );
    assertEquals(
      await Deno.realPath(join(project, ".agents", "skills", "link-skill")),
      await Deno.realPath(libraryPath),
    );

    const again = await mustRun(run, "link", "link-skill", "--agent", "claude");
    assertStringIncludes(again.stdout, "Already linked");

    const all = await mustRun(run, "link", "link-skill", "--all", "--json");
    const parsed = JSON.parse(all.stdout);
    assertEquals(parsed.linked.map((entry: { target: string }) => entry.target), AGENTS);

    // A real folder in an agent slot is never replaced without --force.
    await mustRun(run, "new", "other-skill");
    const foreign = join(agentsRoot, ".codex", "skills", "other-skill");
    await Deno.mkdir(foreign, { recursive: true });
    await Deno.writeTextFile(join(foreign, "keep.txt"), "mine");
    const conflict = await run("link", "other-skill", "--agent", "codex");
    assertEquals(conflict.code, 4);
    assertStringIncludes(conflict.stderr, "does not link to the library");
    assertEquals(await Deno.readTextFile(join(foreign, "keep.txt")), "mine");
    // The preflight failed, so no other target was created either.
    assertEquals(
      await Deno.stat(join(agentsRoot, ".claude", "skills", "other-skill")).then(
        () => true,
        () => false,
      ),
      false,
    );

    const forced = await mustRun(run, "link", "other-skill", "--agent", "codex", "--force");
    assertStringIncludes(forced.stdout, "Linked other-skill → codex");
    assertEquals(
      await Deno.realPath(foreign),
      await Deno.realPath(join(home, "skills", "other-skill")),
    );

    const unlinked = await mustRun(run, "unlink", "link-skill", "--all", "--project");
    assertStringIncludes(unlinked.stdout, "Unlinked link-skill from claude");
    assertEquals(
      await Deno.stat(join(agentsRoot, ".claude", "skills", "link-skill")).then(
        () => true,
        () => false,
      ),
      false,
    );
    assertEquals(
      await Deno.stat(join(libraryPath, SKILL_FILENAME)).then(() => true, () => false),
      true,
    );

    const idle = await mustRun(run, "unlink", "link-skill", "--agent", "claude");
    assertStringIncludes(idle.stdout, "was not linked to any selected target");

    const real = join(agentsRoot, ".claude", "skills", "real-folder");
    await Deno.mkdir(real, { recursive: true });
    await Deno.writeTextFile(join(real, "note.txt"), "not a link");
    const refuse = await run("unlink", "real-folder", "--agent", "claude");
    assertEquals(refuse.code, 4);
    assertStringIncludes(refuse.stderr, "is a real folder");
    const removeCopy = await mustRun(run, "unlink", "real-folder", "--agent", "claude", "--force");
    assertStringIncludes(removeCopy.stdout, "Unlinked real-folder from claude");
    assertEquals(await Deno.stat(real).then(() => true, () => false), false);

    // Link refuses invalid library skills.
    const brokenDir = join(home, "skills", "broken-skill");
    await Deno.mkdir(brokenDir, { recursive: true });
    await Deno.writeTextFile(join(brokenDir, SKILL_FILENAME), "no frontmatter");
    const invalid = await run("link", "broken-skill");
    assertEquals(invalid.code, 4);
    assertStringIncludes(invalid.stderr, "is invalid");
  });
});

Deno.test("remove deletes the library copy and its links only", async () => {
  await withSandbox(async ({ project, home, agentsRoot, run }) => {
    await mustRun(run, "new", "gone-skill");
    await mustRun(run, "link", "gone-skill", "--all", "--project");
    const fake = join(baseAgent(agentsRoot), "gone-skill");
    assert(await Deno.stat(fake).then(() => true, () => false));

    const removed = await mustRun(run, "remove", "gone-skill", "--json");
    const data = JSON.parse(removed.stdout);
    assertEquals(data.name, "gone-skill");
    assertEquals(data.removedLinks.map((entry: { target: string }) => entry.target).sort(), [
      "agents",
      "antigravity",
      "claude",
      "codex",
      "project",
    ]);
    assertEquals(
      await Deno.stat(join(home, "skills", "gone-skill")).then(() => true, () => false),
      false,
    );
    for (const agent of AGENTS) {
      assertEquals(
        await Deno.stat(join(agentsRoot, ...linkDir(agent), "gone-skill")).then(
          () => true,
          () => false,
        ),
        false,
      );
    }
    assertEquals(
      await Deno.stat(join(project, ".agents", "skills", "gone-skill")).then(
        () => true,
        () => false,
      ),
      false,
    );

    const again = await run("remove", "gone-skill");
    assertEquals(again.code, 3);
    assertStringIncludes(again.stderr, "not in the library");
  });
});

Deno.test("progressive-load prints JSON frontmatter and --all includes invalid skills", async () => {
  await withSandbox(async ({ project, run }) => {
    await mustRun(run, "new", "alpha", "--description", "First skill");
    await mustRun(run, "new", "beta", "--description", "Second skill");
    const broken = join(project, ".agents", "skills", "broken");
    await Deno.mkdir(broken, { recursive: true });
    await Deno.writeTextFile(join(broken, SKILL_FILENAME), "---\nname: broken\n---\nBody\n");

    const result = await mustRun(run, "progressive-load");
    const data = JSON.parse(result.stdout);
    assertEquals(data.count, 2);
    assertEquals(data.skills.map((skill: { name: string }) => skill.name), ["alpha", "beta"]);
    assertEquals(data.skills[0].description, "First skill");
    assertEquals(Object.hasOwn(data.skills[0], "raw"), false);
    assertEquals(Object.hasOwn(data.skills[0], "errors"), false);
    assert(Array.isArray(data.skills[0].linked));

    const all = JSON.parse((await mustRun(run, "progressive-load", "--all")).stdout);
    assertEquals(all.count, 3);
    const brokenEntry = all.skills.find((skill: { name: string }) => skill.name === "broken");
    assert(brokenEntry);
    assertFalse(brokenEntry.valid);
    assert(brokenEntry.errors.some((message: string) => message.includes("description")));
  });
});

Deno.test("skill path resolves a skill folder or its SKILL.md", async () => {
  await withSandbox(async ({ home, run }) => {
    await mustRun(run, "new", "path-skill");

    const folder = await mustRun(run, "skill", "path", "path-skill");
    assertEquals(folder.stdout.trim(), join(home, "skills", "path-skill"));

    const file = await mustRun(run, "skill", "path", "path-skill", "--file");
    assertEquals(file.stdout.trim(), join(home, "skills", "path-skill", SKILL_FILENAME));

    const data = JSON.parse((await mustRun(run, "skill", "path", "path-skill", "--json")).stdout);
    assertEquals(data.name, "path-skill");
    assertEquals(data.path, join(home, "skills", "path-skill"));
    assertEquals(data.skillFile, join(home, "skills", "path-skill", SKILL_FILENAME));
    assert(data.valid);

    const missing = await run("skill", "path", "ghost");
    assertEquals(missing.code, 3);

    const badSub = await run("skill", "nope", "path-skill");
    assertEquals(badSub.code, 1);
    assertStringIncludes(badSub.stderr, 'Unknown skill subcommand "nope"');

    const noArg = await run("skill", "path");
    assertEquals(noArg.code, 1);
    assertStringIncludes(noArg.stderr, "Missing required argument <name>");
  });
});

Deno.test("config errors exit 2 with an actionable message", async () => {
  await withSandbox(async ({ base, home, run }) => {
    await Deno.writeTextFile(join(home, "config.json"), "{ not json");
    const broken = await run("list");
    assertEquals(broken.code, 2);
    assertStringIncludes(broken.stderr, "not valid JSON");
    assertStringIncludes(broken.stderr, "config.json");

    await Deno.writeTextFile(
      join(home, "config.json"),
      JSON.stringify({ version: 99, agents: [] }),
    );
    const version = await run("list");
    assertEquals(version.code, 2);
    assertStringIncludes(version.stderr, "config version 99");

    await Deno.writeTextFile(
      join(home, "config.json"),
      JSON.stringify({ version: 1, agents: ["nobody"] }),
    );
    const badAgent = await run("list");
    assertEquals(badAgent.code, 2);
    assertStringIncludes(badAgent.stderr, 'unknown agent "nobody"');

    await Deno.writeTextFile(
      join(home, "config.json"),
      JSON.stringify({ version: 1, agents: ["claude"] }),
    );
    const source = await writeSkill(base, "config-skill");
    const linked = await mustRun(run, "add", source);
    assertStringIncludes(linked.stdout, "linked: claude");
    assertFalse(linked.stdout.includes("codex"));
  });
});

Deno.test("LOCAL_SKILLS_AGENTS sets default link targets when no config file exists", async () => {
  await withSandbox(async ({ base, home, run }) => {
    const previous = Deno.env.get("LOCAL_SKILLS_AGENTS");
    Deno.env.set("LOCAL_SKILLS_AGENTS", "codex");
    try {
      await mustRun(run, "new", "env-skill");
      const data = JSON.parse((await mustRun(run, "link", "env-skill", "--json")).stdout);
      assertEquals(data.linked.map((entry: { target: string }) => entry.target), ["codex"]);
      await Deno.remove(join(home, "skills", "env-skill"), { recursive: true });
      const badSource = await writeSkill(base, "bad-env-skill");
      const result = await run("add", badSource);
      assertEquals(result.code, 0);
      const linked = JSON.parse((await mustRun(run, "link", "bad-env-skill", "--json")).stdout);
      assertEquals(linked.linked.map((entry: { target: string }) => entry.target), ["codex"]);
    } finally {
      if (previous === undefined) Deno.env.delete("LOCAL_SKILLS_AGENTS");
      else Deno.env.set("LOCAL_SKILLS_AGENTS", previous);
    }
  });
});

function linkDir(agent: string): string[] {
  if (agent === "claude") return [".claude", "skills"];
  if (agent === "codex") return [".codex", "skills"];
  if (agent === "antigravity") return [".gemini", "antigravity", "skills"];
  return [".agents", "skills"];
}

function baseAgent(agentsRoot: string): string {
  return join(agentsRoot, ".agents", "skills");
}
