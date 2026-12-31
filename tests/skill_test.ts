import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import {
  parseSkillMd,
  renderSkillTemplate,
  validateFrontmatter,
  validateSkillDir,
} from "../src/skill.ts";
import { parseGitSource } from "../src/store.ts";
import { parseArgs } from "../src/args.ts";
import { UsageError } from "../src/errors.ts";

Deno.test("parseSkillMd reads frontmatter and body with CRLF and quotes", () => {
  const parsed = parseSkillMd(
    '---\r\nname: release-notes\r\ndescription: "Write release notes: from git"\r\n---\r\n# Body\r\nText\r\n',
  );
  assert(parsed.hasFrontmatter);
  assertEquals(parsed.name, "release-notes");
  assertEquals(parsed.description, "Write release notes: from git");
  assertEquals(parsed.body, "# Body\nText");
});

Deno.test("parseSkillMd tolerates a BOM and missing frontmatter", () => {
  const missing = parseSkillMd("\uFEFF# Just a markdown file\n");
  assertFalse(missing.hasFrontmatter);
  assertEquals(missing.name, null);
  assertEquals(missing.body, "# Just a markdown file");

  const unclosed = parseSkillMd("---\nname: x\ndescription: y\n# no closing fence\n");
  assertFalse(unclosed.hasFrontmatter);
});

Deno.test("validateFrontmatter reports each rule with a clear message", () => {
  const empty = validateFrontmatter(parseSkillMd("# no frontmatter"), "demo");
  assert(empty.errors[0].includes("frontmatter"));

  const missing = validateFrontmatter(parseSkillMd("---\nname: demo\n---\nBody"), "demo");
  assert(missing.errors.some((message) => message.includes("description")));

  const badName = validateFrontmatter(
    parseSkillMd("---\nname: Bad_Name\ndescription: x\n---\nBody"),
    "Bad_Name",
  );
  assert(badName.errors.some((message) => message.includes("lowercase letters")));

  const mismatch = validateFrontmatter(
    parseSkillMd("---\nname: one\ndescription: x\n---\nBody"),
    "two",
  );
  assert(mismatch.errors.some((message) => message.includes("does not match folder")));

  const long = validateFrontmatter(
    parseSkillMd(`---\nname: demo\ndescription: ${"x".repeat(1025)}\n---\nBody`),
    "demo",
  );
  assert(long.errors.some((message) => message.includes("longer than 1024")));

  const warning = validateFrontmatter(
    parseSkillMd("---\nname: demo\ndescription: x\n---\n"),
    "demo",
  );
  assertEquals(warning.errors, []);
  assert(warning.warnings.some((message) => message.includes("no instructions")));

  const good = validateFrontmatter(
    parseSkillMd("---\nname: demo\ndescription: x\n---\nBody"),
    "demo",
  );
  assertEquals(good.errors, []);
  assertEquals(good.warnings, []);
});

Deno.test("validateSkillDir checks the folder, the file and the name match", async () => {
  const base = await Deno.makeTempDir({ prefix: "local-skills-skill-" });
  try {
    const missing = await validateSkillDir(join(base, "nope"));
    assertFalse(missing.valid);
    assert(missing.errors[0].includes("not found"));

    const noFile = join(base, "empty");
    await Deno.mkdir(noFile);
    const missingFile = await validateSkillDir(noFile);
    assert(missingFile.errors[0].includes("Missing SKILL.md"));

    const goodDir = join(base, "good-skill");
    await Deno.mkdir(goodDir);
    await Deno.writeTextFile(
      join(goodDir, "SKILL.md"),
      renderSkillTemplate("good-skill", "Use it for tests"),
    );
    const good = await validateSkillDir(goodDir);
    assert(good.valid);
    assertEquals(good.name, "good-skill");
    assertEquals(good.description, "Use it for tests");
    assertStringIncludes(good.body, "## When to use");

    const mismatchDir = join(base, "folder-name");
    await Deno.mkdir(mismatchDir);
    await Deno.writeTextFile(
      join(mismatchDir, "SKILL.md"),
      "---\nname: other-name\ndescription: Something\n---\nBody\n",
    );
    const mismatch = await validateSkillDir(mismatchDir);
    assertFalse(mismatch.valid);
    assert(mismatch.errors.some((message) => message.includes("does not match folder")));
  } finally {
    await Deno.remove(base, { recursive: true });
  }
});

Deno.test("renderSkillTemplate writes valid frontmatter", () => {
  const text = renderSkillTemplate("my-skill");
  const parsed = parseSkillMd(text);
  assertEquals(parsed.name, "my-skill");
  assert(parsed.description?.startsWith("TODO:"));
  assertStringIncludes(text, "# My Skill");
});

Deno.test("parseGitSource understands GitHub tree URLs and shorthand", () => {
  assertEquals(parseGitSource("https://github.com/owner/repo"), {
    url: "https://github.com/owner/repo.git",
  });
  assertEquals(parseGitSource("github.com/owner/repo"), {
    url: "https://github.com/owner/repo.git",
  });
  assertEquals(parseGitSource("https://github.com/owner/repo/tree/main/skills/foo"), {
    url: "https://github.com/owner/repo.git",
    ref: "main",
    subpath: "skills/foo",
  });
  assertEquals(parseGitSource("git@github.com:owner/repo.git"), {
    url: "git@github.com:owner/repo.git",
  });
  assertEquals(parseGitSource("file:///tmp/repo"), { url: "file:///tmp/repo" });
  assertEquals(parseGitSource("./some/local/folder"), undefined);
  assertEquals(parseGitSource("not a url"), undefined);
});

Deno.test("parseArgs handles values, negation, lists and passthrough", () => {
  const args = parseArgs(
    ["--name=release-notes", "-q", "--agent", "claude", "--agent=codex", "--no-color", "--", "-x"],
    [
      { name: "name", type: "string", description: "" },
      { name: "quiet", alias: "q", type: "boolean", description: "" },
      { name: "agent", type: "string[]", description: "" },
      { name: "color", type: "boolean", default: true, description: "" },
    ],
  );
  assertEquals(args.string("name"), "release-notes");
  assert(args.boolean("quiet"));
  assertEquals(args.list("agent"), ["claude", "codex"]);
  assertFalse(args.boolean("color"));
  assertEquals(args.rest, ["-x"]);

  let threw = false;
  try {
    parseArgs(["--bogus"], [{ name: "ok", type: "boolean", description: "" }]);
  } catch (error) {
    threw = error instanceof UsageError;
  }
  assert(threw);
});
