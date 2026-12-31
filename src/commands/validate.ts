import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { ExitCode } from "../errors.ts";

export class ValidateCommand extends Command {
  readonly name = "validate";
  readonly summary = "Validate a skill folder or every installed skill";
  override readonly aliases = ["check"];
  override readonly usage = "local-skills validate [name|path] [options]";
  override readonly details =
    "Checks that SKILL.md exists, its frontmatter has a valid name and description, and the name matches the folder. Exits 4 when a skill is invalid.";
  override readonly examples = [
    "local-skills validate",
    "local-skills validate release-notes",
    "local-skills validate ./my-skill --json",
  ];
  override readonly options = [];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const target = ctx.args.positionalAt(0);
    const results = await ctx.store.validateTarget(target);
    const invalid = results.filter((result) => !result.valid);
    const data = {
      valid: invalid.length === 0,
      checked: results.length,
      invalid: invalid.length,
      results,
    };
    if (results.length === 0) {
      return { text: "No skills found to validate.", data };
    }
    const lines: string[] = [];
    for (const result of results) {
      lines.push(`${result.valid ? "✓" : "✗"} ${result.name}  ${result.path}`);
      for (const error of result.errors) lines.push(`    error: ${error}`);
      for (const warning of result.warnings) lines.push(`    warning: ${warning}`);
    }
    lines.push(
      "",
      invalid.length === 0
        ? `${results.length} skill(s) valid.`
        : `${invalid.length} of ${results.length} skill(s) invalid.`,
    );
    return {
      text: lines.join("\n"),
      data,
      exitCode: invalid.length === 0 ? ExitCode.Ok : ExitCode.State,
    };
  }
}
