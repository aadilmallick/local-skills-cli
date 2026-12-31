import type { OptionSpec } from "../args.ts";
import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { requireAgentId } from "../store.ts";

export class UnlinkCommand extends Command {
  readonly name = "unlink";
  readonly summary = "Remove links from agent folders";
  override readonly usage = "local-skills unlink <name> [options]";
  override readonly details =
    "Removes links created by `local-skills link`. The library copy stays in place. With no options it checks your default agents.";
  override readonly examples = [
    "local-skills unlink release-notes",
    "local-skills unlink release-notes --all",
    "local-skills unlink release-notes --project",
  ];
  override readonly options: OptionSpec[] = [
    {
      name: "agent",
      type: "string[]",
      placeholder: "<agent>",
      description: "Agent to unlink from (repeatable)",
    },
    {
      name: "all",
      type: "boolean",
      description: "Unlink from every supported agent",
    },
    {
      name: "project",
      type: "boolean",
      description: "Unlink from the current project's .agents/skills folder",
    },
    {
      name: "force",
      type: "boolean",
      description: "Also remove a real folder or a link that points elsewhere",
    },
  ];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const name = ctx.args.requirePositional(0, "name");
    const result = await ctx.store.unlinkSkill(name, {
      agents: ctx.args.list("agent").map(requireAgentId),
      all: ctx.args.boolean("all"),
      project: ctx.args.boolean("project"),
      force: ctx.args.boolean("force"),
    });
    const lines = result.removed.map((entry) =>
      `Unlinked ${name} from ${entry.target} (${entry.path})`
    );
    if (result.removed.length === 0) {
      lines.push(`Skill ${name} was not linked to any selected target.`);
    }
    return { text: lines.join("\n"), data: result };
  }
}
