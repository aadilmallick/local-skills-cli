import { AGENT_IDS, type AgentId, AGENTS, requireAgentId, type SkillsStore } from "./store.ts";
import type { SkillValidation } from "./skill.ts";

/** A request the GUI can show to the user as-is. */
export class GuiError extends Error {}

function asRecord(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new GuiError("Invalid request body.");
  }
  return body as Record<string, unknown>;
}

function requireName(body: Record<string, unknown>): string {
  const name = body.name;
  if (typeof name !== "string" || name.trim() === "") {
    throw new GuiError("Choose a skill first.");
  }
  return name.trim();
}

function optionalString(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw new GuiError("Invalid text value.");
  return value;
}

function agentList(value: unknown): AgentId[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new GuiError("Invalid agent list.");
  }
  const agents: AgentId[] = [];
  for (const item of value as string[]) {
    const id = requireAgentId(item);
    if (!agents.includes(id)) agents.push(id);
  }
  return agents;
}

/** Everything the GUI shows on first paint. */
export async function guiState(store: SkillsStore) {
  return {
    home: store.home,
    library: store.libraryDir,
    project: store.projectRoot,
    configPath: store.configPath,
    agents: AGENT_IDS.map((id) => ({
      id,
      label: AGENTS[id].label,
      dir: store.agentSkillsDir(id),
    })),
    defaults: await store.defaultAgents(),
    skills: await store.listSkills(),
  };
}

export async function guiShow(store: SkillsStore, name: string) {
  return await store.getSkillDetail(name);
}

export async function guiValidate(
  store: SkillsStore,
  name?: string,
): Promise<{ valid: boolean; results: SkillValidation[] }> {
  const results = await store.validateTarget(name);
  return { valid: results.every((result) => result.valid), results };
}

export async function guiLink(
  store: SkillsStore,
  input: { name: string; agents: AgentId[]; project: boolean },
) {
  if (input.agents.length === 0 && !input.project) {
    throw new GuiError("Select at least one agent or the project folder.");
  }
  return await store.linkSkill(input.name, {
    agents: input.agents,
    project: input.project,
    force: false,
  });
}

export async function guiUnlink(
  store: SkillsStore,
  input: { name: string; agents: AgentId[]; project: boolean },
) {
  if (input.agents.length === 0 && !input.project) {
    throw new GuiError("Select at least one agent or the project folder.");
  }
  return await store.unlinkSkill(input.name, {
    agents: input.agents,
    project: input.project,
    force: false,
  });
}

export async function guiRemove(store: SkillsStore, name: string) {
  return await store.removeSkill(name);
}

export async function guiAdd(
  store: SkillsStore,
  input: {
    source: string;
    subpath?: string;
    ref?: string;
    noLink: boolean;
    agents: AgentId[];
  },
) {
  if (input.source.trim() === "") throw new GuiError("Enter a skill folder or git URL.");
  const agents: AgentId[] | undefined = input.noLink
    ? []
    : input.agents.length > 0
    ? input.agents
    : undefined;
  return await store.addSkills({
    source: input.source.trim(),
    subpath: input.subpath,
    ref: input.ref,
    agents,
  });
}

export async function guiNew(
  store: SkillsStore,
  input: { name: string; description?: string },
) {
  return await store.newSkill(input.name, { description: input.description });
}

export async function guiSetAgents(store: SkillsStore, agents: AgentId[]) {
  return { defaults: await store.setDefaultAgents(agents) };
}

/**
 * Runs one GUI action against the local store. Shared by the HTTP handler and the tests.
 * The result shape depends on the action; callers pass the type they expect.
 */
export async function guiAction<T = unknown>(store: SkillsStore, rawBody: unknown): Promise<T> {
  const body = asRecord(rawBody);
  const action = body.action;
  let result: unknown;
  switch (action) {
    case "state":
      result = await guiState(store);
      break;
    case "show":
      result = await guiShow(store, requireName(body));
      break;
    case "validate":
      result = await guiValidate(store, optionalString(body.name));
      break;
    case "link":
      result = await guiLink(store, {
        name: requireName(body),
        agents: agentList(body.agents),
        project: body.project === true,
      });
      break;
    case "unlink":
      result = await guiUnlink(store, {
        name: requireName(body),
        agents: agentList(body.agents),
        project: body.project === true,
      });
      break;
    case "remove":
      result = await guiRemove(store, requireName(body));
      break;
    case "add":
      result = await guiAdd(store, {
        source: optionalString(body.source) ?? "",
        subpath: optionalString(body.path),
        ref: optionalString(body.ref),
        noLink: body.noLink === true,
        agents: agentList(body.agents),
      });
      break;
    case "new":
      result = await guiNew(store, {
        name: requireName(body),
        description: optionalString(body.description),
      });
      break;
    case "setAgents":
      result = await guiSetAgents(store, agentList(body.agents));
      break;
    default:
      throw new GuiError(`Unknown action "${String(action)}".`);
  }
  return result as T;
}
