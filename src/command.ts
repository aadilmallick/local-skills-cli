import type { Args, OptionSpec } from "./args.ts";
import type { SkillsStore } from "./store.ts";

/**
 * Everything a command is allowed to touch. Commands never read Deno.args, never call Deno.exit, and
 * never write to stdout directly — that is what makes them testable and reusable by the GUI.
 */
export interface CommandContext {
  store: SkillsStore;
  args: Args;
  json: boolean;
  quiet: boolean;
  color: boolean;
  cwd: string;
  interactive: boolean;
  stdout(text: string): void;
  stderr(text: string): void;
}

export interface CommandOutput {
  /** Human-readable output, printed verbatim unless --json produced `data`. */
  text?: string;
  /** Machine-readable payload for --json. Keep the shape stable; it is a public API. */
  data?: unknown;
  exitCode?: number;
}

/** One command, self-contained: metadata for help + a single execute() behavior. */
export abstract class Command {
  abstract readonly name: string;
  abstract readonly summary: string;
  readonly usage: string = "";
  readonly details: string = "";
  readonly examples: string[] = [];
  readonly options: OptionSpec[] = [];
  readonly aliases: string[] = [];

  /** May be synchronous: commands with no IO do not need to be async. */
  abstract execute(ctx: CommandContext): Promise<CommandOutput> | CommandOutput;
}
