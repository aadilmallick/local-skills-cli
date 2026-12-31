import { Command, type CommandContext, type CommandOutput } from "../command.ts";

export class RemoveCommand extends Command {
  readonly name = "remove";
  readonly summary = "Remove a skill from the library and unlink it";
  override readonly aliases = ["rm"];
  override readonly usage = "local-skills remove <name> [options]";
  override readonly details =
    "Deletes the library copy and removes links that point to it. Skills outside the library are not touched.";
  override readonly examples = [
    "local-skills remove release-notes",
    "local-skills rm release-notes",
  ];
  override readonly options = [];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const name = ctx.args.requirePositional(0, "name");
    const result = await ctx.store.removeSkill(name);
    const lines = [`Removed skill ${result.name} from ${result.path}`];
    for (const link of result.removedLinks) {
      lines.push(`  unlinked from ${link.target} (${link.path})`);
    }
    return { text: lines.join("\n"), data: result };
  }
}
