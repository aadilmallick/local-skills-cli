import { assert, assertEquals, assertFalse, assertRejects } from "@std/assert";
import { join } from "node:path";
import { guiAction, GuiError } from "../src/gui.ts";
import {
  type AddResult,
  type InstalledSkill,
  type LinkResult,
  type RemoveResult,
  type SkillRecord,
  SkillsStore,
  type UnlinkResult,
} from "../src/store.ts";
import type { SkillValidation } from "../src/skill.ts";
import { SKILL_FILENAME } from "../src/skill.ts";
import { MAIN, withSandbox, writeSkill } from "./helpers.ts";

interface GuiAgentInfo {
  id: string;
  label: string;
  dir: string;
}

interface StateResult {
  home: string;
  library: string;
  project: string;
  configPath: string;
  agents: GuiAgentInfo[];
  defaults: string[];
  skills: SkillRecord[];
}

type DetailResult = SkillRecord & { raw: string; body: string };

interface ValidateResult {
  valid: boolean;
  results: SkillValidation[];
}

interface DefaultsResult {
  defaults: string[];
}

async function storeFor(base: string): Promise<SkillsStore> {
  return await SkillsStore.create({
    cwd: join(base, "project"),
    home: join(base, "home"),
    agentRoot: join(base, "agents"),
  });
}

Deno.test("GUI actions create, show, validate, link, unlink and remove a skill", async () => {
  await withSandbox(async ({ base }) => {
    const store = await storeFor(base);

    const initial = await guiAction<StateResult>(store, { action: "state" });
    assertEquals(initial.skills, []);
    assertEquals(initial.defaults, ["claude", "codex", "antigravity"]);
    assertEquals(initial.agents.map((agent) => agent.id), [
      "claude",
      "codex",
      "antigravity",
      "agents",
    ]);

    const created = await guiAction<InstalledSkill>(store, {
      action: "new",
      name: "gui-skill",
      description: "Made in the GUI",
    });
    assertEquals(created.name, "gui-skill");
    assertEquals(created.description, "Made in the GUI");

    const state = await guiAction<StateResult>(store, { action: "state" });
    assertEquals(state.skills.length, 1);
    assertEquals(state.skills[0].name, "gui-skill");
    assertEquals(state.skills[0].links.claude, "none");

    const shown = await guiAction<DetailResult>(store, { action: "show", name: "gui-skill" });
    assertEquals(shown.name, "gui-skill");
    assert(shown.raw.includes("name: gui-skill"));
    assert(shown.body.includes("## When to use"));

    const valid = await guiAction<ValidateResult>(store, { action: "validate", name: "gui-skill" });
    assert(valid.valid);
    assertEquals(valid.results.length, 1);

    const linked = await guiAction<LinkResult>(store, {
      action: "link",
      name: "gui-skill",
      agents: ["claude", "codex"],
      project: true,
    });
    assertEquals(
      linked.linked.map((entry) => entry.target).sort(),
      ["claude", "codex", "project"],
    );
    const afterLink = await guiAction<DetailResult>(store, { action: "show", name: "gui-skill" });
    assertEquals(afterLink.links.claude, "linked");
    assertEquals(afterLink.links.codex, "linked");
    assertEquals(afterLink.links.antigravity, "none");
    assertEquals(afterLink.projectLink, "linked");

    const unlinked = await guiAction<UnlinkResult>(store, {
      action: "unlink",
      name: "gui-skill",
      agents: ["codex"],
      project: false,
    });
    assertEquals(unlinked.removed.map((entry) => entry.target), ["codex"]);
    const afterUnlink = await guiAction<DetailResult>(store, { action: "show", name: "gui-skill" });
    assertEquals(afterUnlink.links.claude, "linked");
    assertEquals(afterUnlink.links.codex, "none");

    const removed = await guiAction<RemoveResult>(store, { action: "remove", name: "gui-skill" });
    assertEquals(removed.name, "gui-skill");
    assertEquals(removed.removedLinks.length, 2);
    assertEquals((await guiAction<StateResult>(store, { action: "state" })).skills, []);
  });
});

Deno.test("GUI adds a local folder and updates default agents", async () => {
  await withSandbox(async ({ base }) => {
    const store = await storeFor(base);
    const source = await writeSkill(join(base, "sources"), "imported-skill", {
      description: "Imported through the GUI",
    });

    const added = await guiAction<AddResult>(store, {
      action: "add",
      source,
      noLink: false,
      agents: [],
    });
    assertEquals(added.installed[0].name, "imported-skill");
    assertEquals(added.linked["imported-skill"], ["claude", "codex", "antigravity"]);

    const state = await guiAction<StateResult>(store, { action: "state" });
    const entry = state.skills.find((skill) => skill.name === "imported-skill");
    assert(entry);
    assertEquals(entry.links.claude, "linked");

    const defaults = await guiAction<DefaultsResult>(store, {
      action: "setAgents",
      agents: ["claude"],
    });
    assertEquals(defaults.defaults, ["claude"]);
    const saved = await guiAction<StateResult>(store, { action: "state" });
    assertEquals(saved.defaults, ["claude"]);

    await assertRejects(
      () => guiAction(store, { action: "setAgents", agents: ["nobody"] }),
      Error,
      'Unknown agent "nobody"',
    );
  });
});

Deno.test("GUI rejects bad requests with clear messages", async () => {
  await withSandbox(async ({ base }) => {
    const store = await storeFor(base);
    await assertRejects(() => guiAction(store, { action: "nope" }), GuiError, "Unknown action");
    await assertRejects(() => guiAction(store, null), GuiError, "Invalid request body");
    await assertRejects(
      () => guiAction(store, { action: "show" }),
      GuiError,
      "Choose a skill first",
    );
    await assertRejects(
      () => guiAction(store, { action: "new", name: "Bad Name" }),
      Error,
      "Invalid skill name",
    );
    await assertRejects(
      () => guiAction(store, { action: "add", source: "" }),
      GuiError,
      "Enter a skill folder or git URL",
    );
    await assertRejects(
      () => guiAction(store, { action: "add", source: "./missing" }),
      Error,
      "Source not found",
    );
    await assertRejects(
      () => guiAction(store, { action: "link", name: "ghost", agents: ["claude"], project: false }),
      Error,
      "not in the library",
    );
    await guiAction(store, { action: "new", name: "real-skill" });
    await assertRejects(
      () => guiAction(store, { action: "link", name: "real-skill", agents: [], project: false }),
      GuiError,
      "Select at least one agent",
    );

    // A foreign folder in an agent slot must not be replaced from the GUI.
    const foreign = join(base, "project", ".agents", "skills", "real-skill");
    await Deno.mkdir(foreign, { recursive: true });
    await Deno.writeTextFile(join(foreign, SKILL_FILENAME), "keep");
    const conflict = await guiAction(store, {
      action: "link",
      name: "real-skill",
      agents: [],
      project: true,
    }).catch((error) => error);
    assert(conflict instanceof Error);
    assert(conflict.message.includes("does not link to the library"));
  });
});

Deno.test("GUI server serves the page and protects the API with host, origin and token", async () => {
  await withSandbox(async ({ base, project, home, agentsRoot }) => {
    await writeSkill(join(base, "page-source"), "page-skill", { description: "From HTTP" });
    const child = new Deno.Command(Deno.execPath(), {
      args: [
        "run",
        "-A",
        MAIN,
        "--home",
        home,
        "--agent-root",
        agentsRoot,
        "--root",
        project,
        "gui",
      ],
      cwd: project,
      stdin: "null",
      stdout: "piped",
      stderr: "piped",
    }).spawn();
    const reader = child.stdout.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let url = "";
    try {
      while (url === "") {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const match = /http:\/\/127\.0\.0\.1:\d+\/#\S+/.exec(buffer);
        if (match) url = match[0];
      }
      assert(url !== "", `GUI did not print a URL. Output: ${buffer}`);
      const [origin, token] = url.split("/#");
      assertEquals(new URL(origin).hostname, "127.0.0.1");

      const page = await fetch(origin + "/");
      assertEquals(page.status, 200);
      const html = await page.text();
      assert(html.includes("local-skills"));
      assert(html.includes("Default agents"));
      assert(page.headers.get("content-security-policy")?.includes("default-src 'none'"));

      const post = (body: unknown, headers: Record<string, string>) =>
        fetch(origin + "/", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify(body),
        });

      // Missing token, wrong origin and wrong host are all rejected.
      assertEquals((await post({ action: "state" }, { Origin: origin })).status, 403);
      assertEquals(
        (await post({ action: "state" }, { Origin: origin, Authorization: "wrong" })).status,
        403,
      );
      assertEquals(
        (await post({ action: "state" }, { Origin: "http://evil.example", Authorization: token }))
          .status,
        403,
      );
      const goodHeaders = { Origin: origin, Authorization: token };
      const stateResponse = await post({ action: "state" }, goodHeaders);
      assertEquals(stateResponse.status, 200);
      const state = await stateResponse.json();
      assertEquals(state.project, project);

      const addResponse = await post(
        { action: "add", source: join(base, "page-source"), noLink: false },
        goodHeaders,
      );
      assertEquals(addResponse.status, 200);
      const added = await addResponse.json();
      assertEquals(added.installed[0].name, "page-skill");

      const showResponse = await post({ action: "show", name: "page-skill" }, goodHeaders);
      const shown = await showResponse.json();
      assert(shown.raw.includes("name: page-skill"));
      assertEquals(shown.links.claude, "linked");

      const errorResponse = await post({ action: "show", name: "ghost" }, goodHeaders);
      assertEquals(errorResponse.status, 400);
      const errorBody = await errorResponse.json();
      assert(errorBody.error.includes("not found"));
    } finally {
      await reader.cancel().catch(() => {});
      child.kill("SIGKILL");
      await child.status.catch(() => {});
    }
  });
});

Deno.test("gui rejects an invalid port before starting a server", async () => {
  await withSandbox(async ({ run }) => {
    const result = await run("gui", "--port", "not-a-port");
    assertEquals(result.code, 1);
    assert(result.stderr.includes("Invalid port"));
    const help = await run("help", "gui");
    assert(help.stdout.includes("--port"));
    assertFalse(help.stdout.includes("undefined"));
  });
});
