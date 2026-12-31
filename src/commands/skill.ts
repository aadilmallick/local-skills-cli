import { join } from "node:path";
import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { UsageError } from "../errors.ts";
import { SKILL_FILENAME } from "../skill.ts";

/** Small helper command for agents: `local-skills skill path <name>`. */
export class SkillCommand extends Command {
  readonly name = "skill";
  readonly summary = "Print the path of a skill folder (skill path <name>)";
  override readonly usage = "local-skills skill path <name> [options]";
  override readonly details =
    "Resolves a skill by name and prints the absolute path of its folder, so an agent can read SKILL.md and its supporting files. The library copy is preferred.";
  override readonly examples = [
    "local-skills skill path release-notes",
    "local-skills skill path release-notes --file",
    "local-skills skill path release-notes --json",
  ];
  override readonly options = [
    {
      name: "file",
      type: "boolean" as const,
      description: `Print the path to ${SKILL_FILENAME} instead of the folder`,
    },
  ];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const subcommand = ctx.args.requirePositional(0, "subcommand", "Supported: skill path <name>");
    if (subcommand !== "path") {
      throw new UsageError(
        `Unknown skill subcommand "${subcommand}".`,
        "Use `local-skills skill path <name>`.",
      );
    }
    const name = ctx.args.requirePositional(1, "name");
    const record = await ctx.store.requireSkill(name);
    const skillFile = join(record.path, SKILL_FILENAME);
    const path = ctx.args.boolean("file") ? skillFile : record.path;
    return {
      text: path,
      data: { name: record.name, path, skillFile, valid: record.valid, origin: record.origin },
    };
  }
}
