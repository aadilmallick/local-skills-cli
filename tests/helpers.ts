import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { runCli } from "../src/cli.ts";
import { renderSkillTemplate, SKILL_FILENAME } from "../src/skill.ts";

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export type Runner = (...argv: string[]) => Promise<RunResult>;

/** Runs the CLI in-process with captured output against an isolated library and agent root. */
export function makeRunner(cwd: string, home: string, agentsRoot: string): Runner {
  return async (...argv: string[]): Promise<RunResult> => {
    let stdout = "";
    let stderr = "";
    const code = await runCli(
      ["--home", home, "--agent-root", agentsRoot, ...argv],
      {
        cwd,
        stdout: (text) => {
          stdout += text;
        },
        stderr: (text) => {
          stderr += text;
        },
        interactive: false,
      },
    );
    return { code, stdout, stderr };
  };
}

export interface Sandbox {
  base: string;
  project: string;
  home: string;
  agentsRoot: string;
  run: Runner;
}

/** Creates an isolated watch folder, library and agent root; cleans up even when a test throws. */
export async function withSandbox(fn: (sandbox: Sandbox) => Promise<void>): Promise<void> {
  const base = await Deno.makeTempDir({ prefix: "local-skills-test-" });
  try {
    const project = join(base, "project");
    const home = join(base, "home");
    const agentsRoot = join(base, "agents");
    await Deno.mkdir(project, { recursive: true });
    await Deno.mkdir(home, { recursive: true });
    await Deno.mkdir(agentsRoot, { recursive: true });
    const run = makeRunner(project, home, agentsRoot);
    await fn({ base, project, home, agentsRoot, run });
  } finally {
    await Deno.remove(base, { recursive: true });
  }
}

export async function writeSkill(
  parent: string,
  name: string,
  options: { description?: string; body?: string; extraFile?: string } = {},
): Promise<string> {
  const dir = join(parent, name);
  await Deno.mkdir(dir, { recursive: true });
  let text = renderSkillTemplate(name, options.description);
  if (options.body !== undefined) {
    text = text.replace("## When to use", `${options.body}\n\n## When to use`);
  }
  await Deno.writeTextFile(join(dir, SKILL_FILENAME), text);
  if (options.extraFile) {
    await Deno.writeTextFile(join(dir, options.extraFile), "supporting file\n");
  }
  return dir;
}

export async function mustRun(run: Runner, ...argv: string[]): Promise<RunResult> {
  const result = await run(...argv);
  if (result.code !== 0) {
    throw new Error(`command failed (${result.code}): ${argv.join(" ")}\n${result.stderr}`);
  }
  return result;
}

export const MAIN = fileURLToPath(new URL("../main.ts", import.meta.url));
