import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { homedir } from "node:os";
import { ConfigError, NotFoundError, StateError } from "./errors.ts";
import {
  NAME_PATTERN,
  parseSkillMd,
  renderSkillTemplate,
  SKILL_FILENAME,
  type SkillValidation,
  validateFrontmatter,
  validateSkillDir,
} from "./skill.ts";
import {
  copyDirectory,
  isRecord,
  lstatIfExists,
  pathExists,
  readTextIfExists,
  removeSymlinkIfExists,
  writeAtomic,
  writeTextFile,
} from "./util.ts";

export const CONFIG_VERSION = 1;
export const DEFAULT_AGENT_IDS = ["claude", "codex", "antigravity"] as const;

export const AGENT_IDS = ["claude", "codex", "antigravity", "agents"] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export const AGENTS: Record<AgentId, { label: string; dir: string }> = {
  claude: { label: "Claude Code", dir: ".claude/skills" },
  codex: { label: "Codex", dir: ".codex/skills" },
  antigravity: { label: "Antigravity", dir: ".gemini/antigravity/skills" },
  agents: { label: "Shared .agents", dir: ".agents/skills" },
};

export type LinkState = "linked" | "copy" | "none";

export interface SkillLocation {
  kind: "library" | "project" | "agent";
  agent: AgentId | null;
  path: string;
}

export interface SkillRecord {
  name: string;
  description: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
  /** Primary folder: the library copy, else the project copy, else the first agent copy. */
  path: string;
  origin: "library" | "project" | "agent";
  library: boolean;
  project: boolean;
  projectLink: LinkState;
  links: Record<AgentId, LinkState>;
  linkPaths: Record<AgentId, string | null>;
  locations: SkillLocation[];
}

export interface StoreConfig {
  version: number;
  agents: AgentId[];
}

export interface StoreOptions {
  cwd?: string;
  home?: string;
  agentRoot?: string;
  root?: string;
}

export interface InstalledSkill {
  name: string;
  description: string;
  path: string;
}

export interface AddResult {
  source: string;
  installed: InstalledSkill[];
  linked: Record<string, string[]>;
  skipped: { name: string; target: string; reason: string }[];
}

export interface LinkEntry {
  target: string;
  path: string;
  status: "linked" | "already" | "copied";
}

export interface LinkResult {
  name: string;
  path: string;
  linked: LinkEntry[];
}

export interface UnlinkResult {
  name: string;
  removed: { target: string; path: string }[];
  notLinked: string[];
}

export interface RemoveResult {
  name: string;
  path: string;
  removedLinks: { target: string; path: string }[];
}

export interface AddOptions {
  source: string;
  subpath?: string;
  ref?: string;
  force?: boolean;
  /** `undefined` links to the default agents, `[]` skips linking. */
  agents?: AgentId[];
}

export interface LinkOptions {
  agents?: AgentId[];
  all?: boolean;
  project?: boolean;
  force?: boolean;
}

export function isAgentId(value: string): value is AgentId {
  return (AGENT_IDS as readonly string[]).includes(value);
}

export function requireAgentId(value: string): AgentId {
  if (!isAgentId(value)) {
    throw new StateError(
      `Unknown agent "${value}".`,
      `Use one of: ${AGENT_IDS.join(", ")}.`,
    );
  }
  return value;
}

function userHomeDirectory(): string {
  const fromEnv = Deno.env.get("HOME") ?? Deno.env.get("USERPROFILE");
  if (fromEnv && fromEnv.trim() !== "") return resolve(fromEnv);
  return homedir();
}

async function findProjectRoot(start: string, stopAt: string[]): Promise<string> {
  const stops = new Set(stopAt.map((dir) => resolve(dir)));
  let current = resolve(start);
  while (true) {
    if (await pathExists(join(current, ".git"))) return current;
    if (!stops.has(current) && await pathExists(join(current, ".agents", "skills"))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) return resolve(start);
    current = parent;
  }
}

function parseAgentList(raw: string, source: string): AgentId[] {
  const parts = raw.split(",").map((part) => part.trim().toLowerCase()).filter((part) =>
    part !== ""
  );
  if (parts.length === 0) return [];
  const invalid = parts.filter((part) => !isAgentId(part));
  if (invalid.length > 0) {
    throw new ConfigError(
      `${source} contains unknown agent(s): ${invalid.join(", ")}.`,
      undefined,
      `Use one of: ${AGENT_IDS.join(", ")}.`,
    );
  }
  return [...new Set(parts as AgentId[])];
}

/** The library plus every place a skill can live. Pure local state; nothing leaves the machine. */
export class SkillsStore {
  readonly cwd: string;
  readonly home: string;
  readonly agentsRoot: string;
  readonly userHome: string;
  readonly projectRoot: string;
  readonly libraryDir: string;
  readonly configPath: string;

  private constructor(
    options: {
      cwd: string;
      home: string;
      agentsRoot: string;
      userHome: string;
      projectRoot: string;
    },
  ) {
    this.cwd = options.cwd;
    this.home = options.home;
    this.agentsRoot = options.agentsRoot;
    this.userHome = options.userHome;
    this.projectRoot = options.projectRoot;
    this.libraryDir = join(this.home, "skills");
    this.configPath = join(this.home, "config.json");
  }

  static async create(options: StoreOptions = {}): Promise<SkillsStore> {
    const cwd = resolve(options.cwd ?? Deno.cwd());
    const userHome = userHomeDirectory();
    const home = resolve(
      options.home ?? Deno.env.get("LOCAL_SKILLS_HOME") ?? join(userHome, ".local-skills"),
    );
    const agentsRoot = resolve(
      options.agentRoot ?? Deno.env.get("LOCAL_SKILLS_AGENT_ROOT") ?? userHome,
    );
    const projectRoot = options.root
      ? resolve(cwd, options.root)
      : await findProjectRoot(cwd, [userHome, agentsRoot, home]);
    return new SkillsStore({ cwd, home, agentsRoot, userHome, projectRoot });
  }

  get projectSkillsDir(): string {
    return join(this.projectRoot, ".agents", "skills");
  }

  agentSkillsDir(agent: AgentId): string {
    return join(this.agentsRoot, ...AGENTS[agent].dir.split("/"));
  }

  librarySkillDir(name: string): string {
    return join(this.libraryDir, name);
  }

  async config(): Promise<StoreConfig> {
    const text = await readTextIfExists(this.configPath);
    if (text === undefined) {
      const envAgents = Deno.env.get("LOCAL_SKILLS_AGENTS");
      const agents = envAgents !== undefined
        ? parseAgentList(envAgents, "LOCAL_SKILLS_AGENTS")
        : [...DEFAULT_AGENT_IDS];
      return { version: CONFIG_VERSION, agents };
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch (error) {
      throw new ConfigError(`${this.configPath} is not valid JSON: ${(error as Error).message}`);
    }
    if (!isRecord(raw)) throw new ConfigError(`${this.configPath} must contain a JSON object.`);
    const version = raw.version ?? CONFIG_VERSION;
    if (version !== CONFIG_VERSION) {
      throw new ConfigError(
        `${this.configPath} uses config version ${
          String(version)
        }, but this build supports ${CONFIG_VERSION}.`,
      );
    }
    const agentsRaw = raw.agents ?? [...DEFAULT_AGENT_IDS];
    if (!Array.isArray(agentsRaw) || agentsRaw.some((item) => typeof item !== "string")) {
      throw new ConfigError(`${this.configPath}: "agents" must be an array of agent ids.`);
    }
    const agents: AgentId[] = [];
    for (const item of agentsRaw as string[]) {
      if (!isAgentId(item)) {
        throw new ConfigError(
          `${this.configPath} contains unknown agent "${item}".`,
          undefined,
          `Use one of: ${AGENT_IDS.join(", ")}.`,
        );
      }
      if (!agents.includes(item)) agents.push(item);
    }
    return { version: CONFIG_VERSION, agents };
  }

  async defaultAgents(): Promise<AgentId[]> {
    return (await this.config()).agents;
  }

  async setDefaultAgents(agents: string[]): Promise<AgentId[]> {
    const unique: AgentId[] = [];
    for (const value of agents) {
      const id = requireAgentId(value);
      if (!unique.includes(id)) unique.push(id);
    }
    const config: StoreConfig = { version: CONFIG_VERSION, agents: unique };
    await writeAtomic(this.configPath, JSON.stringify(config, null, 2) + "\n");
    return unique;
  }

  private async linkStateFor(target: string, libraryPath: string | null): Promise<LinkState> {
    const info = await lstatIfExists(target);
    if (!info) return "none";
    if (info.isSymlink && libraryPath) {
      try {
        if (await Deno.realPath(target) === await Deno.realPath(libraryPath)) return "linked";
      } catch {
        // Dangling or unreadable link: treat it as some other folder's link.
      }
    }
    return "copy";
  }

  private async scanSkillDirs(base: string): Promise<string[]> {
    const found: string[] = [];
    let entries: Deno.DirEntry[];
    try {
      entries = [];
      for await (const entry of Deno.readDir(base)) entries.push(entry);
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) return found;
      throw error;
    }
    for (const entry of entries) {
      const full = join(base, entry.name);
      let info: Deno.FileInfo;
      try {
        info = await Deno.stat(full);
      } catch {
        continue;
      }
      if (!info.isDirectory) continue;
      if (await pathExists(join(full, SKILL_FILENAME))) found.push(full);
    }
    return found.sort();
  }

  /** Every skill found in the library, the project and each agent folder, grouped by name. */
  async listSkills(): Promise<SkillRecord[]> {
    const grouped = new Map<string, SkillLocation[]>();
    const addLocation = (location: SkillLocation) => {
      const name = basename(location.path);
      const existing = grouped.get(name);
      if (existing) existing.push(location);
      else grouped.set(name, [location]);
    };

    for (const path of await this.scanSkillDirs(this.libraryDir)) {
      addLocation({ kind: "library", agent: null, path });
    }
    for (const path of await this.scanSkillDirs(this.projectSkillsDir)) {
      addLocation({ kind: "project", agent: null, path });
    }
    for (const agent of AGENT_IDS) {
      for (const path of await this.scanSkillDirs(this.agentSkillsDir(agent))) {
        addLocation({ kind: "agent", agent, path });
      }
    }

    const records: SkillRecord[] = [];
    for (const [name, locations] of grouped) {
      const library = locations.find((loc) => loc.kind === "library");
      const project = locations.find((loc) => loc.kind === "project");
      const agentLoc = locations.find((loc) => loc.kind === "agent");
      const primary = library ?? project ?? agentLoc;
      if (!primary) continue;
      const validation = await validateSkillDir(primary.path);
      const libraryPath = library?.path ?? null;

      const links = {} as Record<AgentId, LinkState>;
      const linkPaths = {} as Record<AgentId, string | null>;
      for (const agent of AGENT_IDS) {
        const target = join(this.agentSkillsDir(agent), name);
        const state = await this.linkStateFor(target, libraryPath);
        links[agent] = state;
        linkPaths[agent] = state === "none" ? null : target;
      }
      const projectTarget = join(this.projectSkillsDir, name);
      const projectState = await this.linkStateFor(projectTarget, libraryPath);

      records.push({
        name,
        description: validation.description,
        valid: validation.valid,
        errors: validation.errors,
        warnings: validation.warnings,
        path: primary.path,
        origin: primary.kind,
        library: library !== undefined,
        project: project !== undefined || (projectState !== "none" && projectState !== "linked"),
        projectLink: project !== undefined && !library ? "copy" : projectState,
        links,
        linkPaths,
        locations: locations.map((loc) => ({ ...loc })),
      });
    }
    return records.sort((a, b) => a.name.localeCompare(b.name));
  }

  async findSkill(name: string): Promise<SkillRecord | undefined> {
    const records = await this.listSkills();
    return records.find((record) => record.name === name);
  }

  async requireSkill(name: string): Promise<SkillRecord> {
    const record = await this.findSkill(name);
    if (!record) {
      throw new NotFoundError(
        `Skill "${name}" was not found.`,
        "Run `local-skills list` to see installed skills.",
      );
    }
    return record;
  }

  async getSkillDetail(name: string): Promise<SkillRecord & { raw: string; body: string }> {
    const record = await this.requireSkill(name);
    const raw = await readTextIfExists(join(record.path, SKILL_FILENAME)) ?? "";
    const parsed = parseSkillMd(raw);
    return { ...record, raw, body: parsed.body };
  }

  async newSkill(
    name: string,
    options: { description?: string; force?: boolean } = {},
  ): Promise<InstalledSkill> {
    if (name.length > 64 || !NAME_PATTERN.test(name)) {
      throw new StateError(
        `Invalid skill name "${name}".`,
        "Use lowercase letters, digits and single hyphens, for example `release-notes`.",
      );
    }
    const dir = this.librarySkillDir(name);
    if (await pathExists(dir) && !options.force) {
      throw new StateError(
        `Skill "${name}" already exists at ${dir}.`,
        "Pass --force to overwrite it.",
      );
    }
    if (await pathExists(dir)) await Deno.remove(dir, { recursive: true });
    const description = options.description?.trim() || undefined;
    await writeTextFile(join(dir, SKILL_FILENAME), renderSkillTemplate(name, description));
    const validation = await validateSkillDir(dir);
    return { name, description: validation.description, path: dir };
  }

  /** Resolves a target list for link/unlink. */
  private async resolveTargets(
    options: LinkOptions,
  ): Promise<{ target: string; dir: string }[]> {
    const selected: { target: string; dir: string }[] = [];
    const hasAgentFlag = options.agents !== undefined && options.agents.length > 0;
    const agentIds: AgentId[] = options.all
      ? [...AGENT_IDS]
      : hasAgentFlag
      ? options.agents!.map(requireAgentId)
      : options.project && !options.all
      ? []
      : await this.defaultAgents();
    for (const agent of [...new Set(agentIds)]) {
      selected.push({ target: agent, dir: this.agentSkillsDir(agent) });
    }
    if (options.project) {
      selected.push({ target: "project", dir: this.projectSkillsDir });
    }
    return selected;
  }

  private async linkIsCurrent(targetPath: string, libraryPath: string): Promise<boolean> {
    const info = await lstatIfExists(targetPath);
    if (!info || !info.isSymlink) return false;
    try {
      return await Deno.realPath(targetPath) === await Deno.realPath(libraryPath);
    } catch {
      return false;
    }
  }

  async linkSkill(name: string, options: LinkOptions = {}): Promise<LinkResult> {
    const libraryPath = this.librarySkillDir(name);
    if (!(await pathExists(join(libraryPath, SKILL_FILENAME)))) {
      throw new NotFoundError(
        `Skill "${name}" is not in the library.`,
        "Run `local-skills add <source>` to install it, or `local-skills list` to see skills.",
      );
    }
    const validation = await validateSkillDir(libraryPath);
    if (!validation.valid) {
      throw new StateError(
        `Skill "${name}" is invalid: ${validation.errors.join(" ")}`,
        `Run \`local-skills validate ${name}\` for details.`,
      );
    }
    const targets = await this.resolveTargets(options);
    if (targets.length === 0) {
      return { name, path: libraryPath, linked: [] };
    }

    // Preflight every target before creating anything, so a conflict cannot leave half the links.
    const planned: { target: string; path: string; action: "create" | "already" | "replace" }[] =
      [];
    for (const item of targets) {
      const targetPath = join(item.dir, name);
      const info = await lstatIfExists(targetPath);
      if (!info) {
        planned.push({ target: item.target, path: targetPath, action: "create" });
        continue;
      }
      if (await this.linkIsCurrent(targetPath, libraryPath)) {
        planned.push({ target: item.target, path: targetPath, action: "already" });
        continue;
      }
      if (!options.force) {
        throw new StateError(
          `${targetPath} already exists and does not link to the library.`,
          "Pass --force to replace it, or choose another agent.",
        );
      }
      planned.push({ target: item.target, path: targetPath, action: "replace" });
    }

    const linked: LinkEntry[] = [];
    for (let index = 0; index < planned.length; index++) {
      const plan = planned[index];
      if (plan.action === "already") {
        linked.push({ target: plan.target, path: plan.path, status: "already" });
        continue;
      }
      if (plan.action === "replace") {
        await Deno.remove(plan.path, { recursive: true });
      }
      await Deno.mkdir(dirname(plan.path), { recursive: true });
      const mode = await createSkillLink(libraryPath, plan.path);
      linked.push({
        target: plan.target,
        path: plan.path,
        status: mode === "symlink" ? "linked" : "copied",
      });
    }
    return { name, path: libraryPath, linked };
  }

  async unlinkSkill(name: string, options: LinkOptions = {}): Promise<UnlinkResult> {
    const libraryPath = this.librarySkillDir(name);
    const targets = await this.resolveTargets(options);
    const removable: { target: string; path: string }[] = [];
    const notLinked: string[] = [];
    for (const item of targets) {
      const targetPath = join(item.dir, name);
      const info = await lstatIfExists(targetPath);
      if (!info) {
        notLinked.push(item.target);
        continue;
      }
      if (info.isSymlink) {
        let pointsHere = false;
        try {
          pointsHere = await this.linkIsCurrent(targetPath, libraryPath);
        } catch {
          pointsHere = false;
        }
        if (!pointsHere) {
          // A link to somewhere else: remove it only with --force.
          if (!options.force) {
            throw new StateError(
              `${targetPath} is a link to another folder.`,
              "Pass --force to remove it anyway.",
            );
          }
        }
        removable.push({ target: item.target, path: targetPath });
        continue;
      }
      if (!options.force) {
        throw new StateError(
          `${targetPath} is a real folder, not a link to the library.`,
          "Pass --force to remove that folder, or move it yourself.",
        );
      }
      removable.push({ target: item.target, path: targetPath });
    }
    for (const item of removable) {
      await Deno.remove(item.path, { recursive: true });
    }
    return { name, removed: removable, notLinked };
  }

  async removeSkill(name: string): Promise<RemoveResult> {
    const libraryPath = this.librarySkillDir(name);
    if (!(await pathExists(join(libraryPath, SKILL_FILENAME)))) {
      throw new NotFoundError(
        `Skill "${name}" is not in the library.`,
        "Only library skills can be removed. Run `local-skills list` to see them.",
      );
    }
    const removedLinks: { target: string; path: string }[] = [];
    const candidates: { target: string; dir: string }[] = [
      ...AGENT_IDS.map((agent) => ({ target: agent as string, dir: this.agentSkillsDir(agent) })),
      { target: "project", dir: this.projectSkillsDir },
    ];
    for (const item of candidates) {
      const targetPath = join(item.dir, name);
      if (await this.linkIsCurrent(targetPath, libraryPath)) {
        if (await removeSymlinkIfExists(targetPath)) {
          removedLinks.push({ target: item.target, path: targetPath });
        }
      }
    }
    await Deno.remove(libraryPath, { recursive: true });
    return { name, path: libraryPath, removedLinks };
  }

  async validateTarget(target?: string): Promise<SkillValidation[]> {
    if (target !== undefined && target !== "") {
      const looksLikePath = target === "." || target.includes("/") || target.includes("\\") ||
        isAbsolute(target) || await pathExists(resolve(this.cwd, target));
      if (looksLikePath) {
        const dir = resolve(this.cwd, target);
        const info = await lstatIfExists(dir);
        if (!info) {
          throw new NotFoundError(
            `Path not found: ${dir}`,
            "Pass a skill folder, a SKILL.md file, or the name of an installed skill.",
          );
        }
        const folder = basename(dir) === SKILL_FILENAME ? dirname(dir) : dir;
        return [await validateSkillDir(folder)];
      }
      const libraryPath = this.librarySkillDir(target);
      if (await pathExists(join(libraryPath, SKILL_FILENAME))) {
        return [await validateSkillDir(libraryPath)];
      }
      const record = await this.findSkill(target);
      if (record) return [await validateSkillDir(record.path)];
      throw new NotFoundError(
        `Skill "${target}" was not found as a path or installed skill.`,
        "Run `local-skills validate` with no argument to check all skills.",
      );
    }
    const records = await this.listSkills();
    const results: SkillValidation[] = [];
    for (const record of records) {
      results.push(await validateSkillDir(record.path));
    }
    return results;
  }

  async addSkills(options: AddOptions): Promise<AddResult> {
    const source = options.source;
    if (!source || source.trim() === "") {
      throw new NotFoundError("No source given.", "Pass a skill folder or a git URL.");
    }
    let fetchedRoot: string;
    let cleanup: string | undefined;
    const localPath = resolve(this.cwd, source);
    const localInfo = await lstatIfExists(localPath);
    if (localInfo) {
      if (localInfo.isDirectory) {
        fetchedRoot = localPath;
      } else if (basename(localPath) === SKILL_FILENAME) {
        fetchedRoot = dirname(localPath);
      } else {
        throw new NotFoundError(
          `Source is not a folder or SKILL.md file: ${localPath}`,
        );
      }
    } else {
      const git = parseGitSource(source);
      if (!git) {
        throw new NotFoundError(
          `Source not found: ${source}`,
          "Pass an existing folder or a git URL such as https://github.com/owner/repo.",
        );
      }
      cleanup = await Deno.makeTempDir({ prefix: "local-skills-add-" });
      fetchedRoot = join(cleanup, "repo");
      const args = ["clone", "--depth", "1"];
      const ref = options.ref ?? git.ref;
      if (ref) args.push("--branch", ref);
      args.push("--", git.url, fetchedRoot);
      const output = await runProcess("git", args, this.cwd);
      if (output.code !== 0) {
        const detail = output.stderr.trim().split("\n").slice(-2).join(" ");
        throw new StateError(
          `git clone failed for ${source}${detail ? `: ${detail}` : "."}`,
          "Check the URL, the ref and that git is installed.",
        );
      }
      if (!options.subpath && git.subpath) options = { ...options, subpath: git.subpath };
    }

    try {
      const root = options.subpath ? resolveSafeSubpath(fetchedRoot, options.subpath) : fetchedRoot;
      const candidates = await findSkillDirs(root);
      if (candidates.length === 0) {
        throw new NotFoundError(
          `No ${SKILL_FILENAME} found in ${source}${
            options.subpath ? ` at ${options.subpath}` : ""
          }.`,
          "Point at a skill folder or a repo with skill folders one level down.",
        );
      }

      const planned: { sourceDir: string; name: string; description: string; target: string }[] =
        [];
      for (const dir of candidates) {
        const raw = await readTextIfExists(join(dir, SKILL_FILENAME));
        if (raw === undefined) continue;
        const parsed = parseSkillMd(raw);
        if (parsed.name === null || parsed.name === "") {
          throw new StateError(
            `Skill at ${dir} is invalid: SKILL.md frontmatter is missing \`name\`.`,
            "Fix its SKILL.md frontmatter, then run add again.",
          );
        }
        // The folder is installed under the frontmatter name, so a different source folder
        // name is fine here.
        const checked = validateFrontmatter(parsed, parsed.name);
        if (checked.errors.length > 0) {
          throw new StateError(
            `Skill at ${dir} is invalid: ${checked.errors.join(" ")}`,
            "Fix its SKILL.md frontmatter, then run add again.",
          );
        }
        if (planned.some((item) => item.name === parsed.name)) {
          throw new StateError(`Source contains two skills named "${parsed.name}".`);
        }
        planned.push({
          sourceDir: dir,
          name: parsed.name,
          description: parsed.description ?? "",
          target: this.librarySkillDir(parsed.name),
        });
      }

      for (const item of planned) {
        if (resolve(item.sourceDir) === resolve(item.target)) {
          throw new StateError(
            `Skill "${item.name}" is already in the library at ${item.target}.`,
          );
        }
        if (await pathExists(item.target) && !options.force) {
          throw new StateError(
            `Skill "${item.name}" already exists at ${item.target}.`,
            "Pass --force to replace it.",
          );
        }
      }
      for (const item of planned) {
        if (await pathExists(item.target)) await Deno.remove(item.target, { recursive: true });
        await copyDirectory(item.sourceDir, item.target);
      }

      const agents = options.agents ?? await this.defaultAgents();
      const linked: Record<string, string[]> = {};
      const skipped: { name: string; target: string; reason: string }[] = [];
      for (const item of planned) {
        linked[item.name] = [];
        for (const agent of [...new Set(agents)]) {
          const targetPath = join(this.agentSkillsDir(agent), item.name);
          if (await this.linkIsCurrent(targetPath, item.target)) {
            linked[item.name].push(agent);
            continue;
          }
          if (await lstatIfExists(targetPath)) {
            skipped.push({
              name: item.name,
              target: agent,
              reason: `${targetPath} already exists`,
            });
            continue;
          }
          try {
            const result = await this.linkSkill(item.name, { agents: [agent] });
            if (result.linked.length > 0) linked[item.name].push(agent);
          } catch (error) {
            skipped.push({
              name: item.name,
              target: agent,
              reason: error instanceof Error ? error.message : String(error),
            });
          }
        }
      }

      return {
        source,
        installed: planned.map((item) => ({
          name: item.name,
          description: item.description,
          path: item.target,
        })),
        linked,
        skipped,
      };
    } finally {
      if (cleanup) await Deno.remove(cleanup, { recursive: true }).catch(() => {});
    }
  }
}

function resolveSafeSubpath(root: string, subpath: string): string {
  const cleaned = subpath.replace(/^[/\\]+/, "");
  if (cleaned.split(/[/\\]/).some((part) => part === "..")) {
    throw new StateError(`Invalid subfolder "${subpath}".`, "Subfolders cannot contain `..`.");
  }
  const resolved = resolve(root, cleaned);
  const rel = resolved.slice(resolve(root).length);
  if (!resolved.startsWith(resolve(root)) || (rel !== "" && !/^[/\\]/.test(rel))) {
    throw new StateError(`Invalid subfolder "${subpath}".`);
  }
  return resolved;
}

async function runProcess(
  program: string,
  args: string[],
  cwd: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const output = await new Deno.Command(program, {
      args,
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
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) {
      throw new StateError(
        `Could not run "${program}". Install git to add skills from a repository.`,
      );
    }
    throw error;
  }
}

export function parseGitSource(
  source: string,
): { url: string; ref?: string; subpath?: string } | undefined {
  const trimmed = source.trim();
  if (trimmed.startsWith("git@") || trimmed.startsWith("ssh://")) {
    return { url: trimmed };
  }
  let candidate = trimmed;
  if (/^github\.com\//i.test(candidate)) candidate = `https://${candidate}`;
  if (!/^(https?:\/\/|file:\/\/)/i.test(candidate)) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return undefined;
  }
  const segments = parsed.pathname.split("/").filter((part) => part !== "");
  if (parsed.hostname.toLowerCase() === "github.com" && segments.length >= 4) {
    const marker = segments[2];
    if (marker === "tree") {
      const owner = segments[0];
      const repo = segments[1].replace(/\.git$/, "");
      const ref = segments[3];
      const subpath = segments.slice(4).join("/");
      return {
        url: `https://github.com/${owner}/${repo}.git`,
        ref,
        subpath: subpath || undefined,
      };
    }
  }
  if (parsed.hostname.toLowerCase() === "github.com" && segments.length === 2) {
    const owner = segments[0];
    const repo = segments[1].replace(/\.git$/, "");
    return { url: `https://github.com/${owner}/${repo}.git` };
  }
  return { url: trimmed };
}

async function findSkillDirs(root: string): Promise<string[]> {
  const info = await lstatIfExists(root);
  if (!info || !info.isDirectory) return [];
  if (await pathExists(join(root, SKILL_FILENAME))) return [root];
  const found: string[] = [];
  const seen = new Set<string>();
  const add = async (dir: string) => {
    if (!(await pathExists(join(dir, SKILL_FILENAME)))) return;
    const real = await Deno.realPath(dir).catch(() => dir);
    if (seen.has(real)) return;
    seen.add(real);
    found.push(dir);
  };
  const baseDirs = [root, join(root, "skills"), join(root, ".agents", "skills")];
  for (const base of baseDirs) {
    const entries: Deno.DirEntry[] = [];
    try {
      for await (const entry of Deno.readDir(base)) entries.push(entry);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(base, entry.name);
      const stat = await lstatIfExists(full);
      if (!stat || stat.isSymlink) continue;
      if (stat.isDirectory) await add(full);
    }
  }
  return found.sort();
}

async function createSkillLink(
  libraryPath: string,
  targetPath: string,
): Promise<"symlink" | "copied"> {
  if (Deno.build.os === "windows") {
    try {
      await Deno.symlink(libraryPath, targetPath, { type: "junction" });
      return "symlink";
    } catch {
      // Fall through to a copy when junctions are not available.
    }
  } else {
    try {
      await Deno.symlink(libraryPath, targetPath);
      return "symlink";
    } catch (error) {
      if (
        !(error instanceof Deno.errors.PermissionDenied) &&
        !(error instanceof Deno.errors.NotSupported)
      ) {
        throw error;
      }
    }
  }
  await copyDirectory(libraryPath, targetPath);
  return "copied";
}
