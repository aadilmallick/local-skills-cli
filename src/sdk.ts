/**
 * Programmatic surface for local-skills. The CLI and the GUI both use the same store.
 *
 *   import { SkillsStore } from "./src/sdk.ts";
 *   const store = await SkillsStore.create();
 *   await store.addSkills({ source: "./my-skill" });
 *   const skills = await store.listSkills();
 */
export {
  AGENT_IDS,
  AGENTS,
  CONFIG_VERSION,
  DEFAULT_AGENT_IDS,
  isAgentId,
  requireAgentId,
  SkillsStore,
} from "./store.ts";
export type {
  AddOptions,
  AddResult,
  AgentId,
  InstalledSkill,
  LinkEntry,
  LinkOptions,
  LinkResult,
  LinkState,
  RemoveResult,
  SkillLocation,
  SkillRecord,
  StoreConfig,
  StoreOptions,
  UnlinkResult,
} from "./store.ts";
export {
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  NAME_PATTERN,
  parseSkillMd,
  renderSkillTemplate,
  SKILL_FILENAME,
  validateFrontmatter,
  validateSkillDir,
} from "./skill.ts";
export type { ParsedSkillMd, SkillValidation } from "./skill.ts";
export {
  CliError,
  ConfigError,
  ExitCode,
  IOError,
  NotFoundError,
  StateError,
  UsageError,
} from "./errors.ts";
export type { ExitCodeValue } from "./errors.ts";
export { runCli } from "./cli.ts";
export type { CliIO } from "./cli.ts";
export { guiAction, GuiError } from "./gui.ts";
export { VERSION } from "./version.ts";
