import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import { MAIN, withSandbox, writeSkill } from "./helpers.ts";
import { VERSION } from "../src/version.ts";

/** Spawns the real entrypoint, like a user would: real argv, real stdin/stdout, real exit codes. */
async function spawnCli(
  cwd: string,
  args: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  const output = await new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", MAIN, ...args],
    cwd,
    stdin: "null",
    stdout: "piped",
    stderr: "piped",
  }).output();
  const decoder = new TextDecoder();
  return {
    code: output.code,
    stdout: decoder.decode(output.stdout),
    stderr: decoder.decode(output.stderr),
  };
}

Deno.test("e2e: spawned CLI prints help and version from an empty directory", async () => {
  await withSandbox(async ({ project, home, agentsRoot }) => {
    const isolated = await Deno.makeTempDir({ prefix: "local-skills-e2e-" });
    try {
      const version = await spawnCli(isolated, ["--version"]);
      assertEquals(version.code, 0);
      assertEquals(version.stdout.trim(), `local-skills ${VERSION}`);

      const help = await spawnCli(isolated, ["help"]);
      assertEquals(help.code, 0);
      assertStringIncludes(help.stdout, "progressive-load");
      assertStringIncludes(help.stdout, "Open a local web UI");

      const unknown = await spawnCli(isolated, ["nope"]);
      assertEquals(unknown.code, 1);
      assertStringIncludes(unknown.stderr, 'unknown command "nope"');
      assertStringIncludes(unknown.stdout, "Usage");
    } finally {
      await Deno.remove(isolated, { recursive: true });
    }

    const flags = ["--home", home, "--agent-root", agentsRoot, "--root", project];
    const created = await spawnCli(project, [
      ...flags,
      "new",
      "e2e-skill",
      "--description",
      "Spawned",
    ]);
    assertEquals(created.code, 0);

    const load = await spawnCli(project, [...flags, "progressive-load"]);
    assertEquals(load.code, 0);
    const data = JSON.parse(load.stdout);
    assertEquals(data.skills[0].name, "e2e-skill");
    assertEquals(data.skills[0].description, "Spawned");

    const path = await spawnCli(project, [...flags, "skill", "path", "e2e-skill"]);
    assertEquals(path.code, 0);
    assert(path.stdout.trim().endsWith(join("skills", "e2e-skill")));

    const missing = await spawnCli(project, [...flags, "show", "ghost"]);
    assertEquals(missing.code, 3);
    assertStringIncludes(missing.stderr, "not found");
  });
});

Deno.test("e2e: progressive-load keeps stdout valid JSON when stderr is written", async () => {
  await withSandbox(async ({ base, project, home, agentsRoot }) => {
    await writeSkill(join(base, "src"), "quiet-skill");
    const flags = ["--home", home, "--agent-root", agentsRoot, "--root", project];
    const added = await spawnCli(project, [...flags, "add", join(base, "src", "quiet-skill")]);
    assertEquals(added.code, 0);
    assertStringIncludes(added.stdout, "Installed quiet-skill");

    const load = await spawnCli(project, [...flags, "progressive-load"]);
    assertEquals(load.code, 0);
    const parsed = JSON.parse(load.stdout);
    assert(Array.isArray(parsed.skills));
    assert(!load.stdout.includes("\u001b["));
  });
});
