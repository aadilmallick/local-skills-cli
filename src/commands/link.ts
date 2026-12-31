import type { OptionSpec } from "../args.ts";
import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { requireAgentId } from "../store.ts";

export class LinkCommand extends Command {
  readonly name = "link";
  readonly summary = "Link a library skill into agent folders";
  override readonly usage = "local-skills link <name> [options]";
  override readonly details =
    "Creates a symlink from each agent's skills folder to the library copy, so every agent reads the same SKILL.md. With no options it links to your default agents.";
  override readonly examples = [
    "local-skills link release-notes",
    "local-skills link release-notes --agent claude --agent codex",
    "local-skills link release-notes --all",
    "local-skills link release-notes --project",
  ];
  override readonly options: OptionSpec[] = [
    {
      name: "agent",
      type: "string[]",
      placeholder: "<agent>",
      description: "Agent to link to: claude, codex, antigravity or agents (repeatable)",
    },
    {
      name: "all",
      type: "boolean",
      description: "Link to every supported agent",
    },
    {
      name: "project",
      type: "boolean",
      description: "Link into the current project's .agents/skills folder",
    },
    {
      name: "force",
      type: "boolean",
      description: "Replace a folder or link that does not point at the library",
    },
  ];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const name = ctx.args.requirePositional(0, "name");
    const result = await ctx.store.linkSkill(name, {
      agents: ctx.args.list("agent").map(requireAgentId),
      all: ctx.args.boolean("all"),
      project: ctx.args.boolean("project"),
      force: ctx.args.boolean("force"),
    });
    if (result.linked.length === 0) {
      return {
        text: `No link targets selected for ${name}. Pass --agent, --all or --project.`,
        data: result,
      };
    }
    const lines = result.linked.map((entry) => {
      const verb = entry.status === "already"
        ? "Already linked"
        : entry.status === "copied"
        ? "Copied (symlinks unavailable)"
        : "Linked";
      return `${verb} ${name} → ${entry.target} (${entry.path})`;
    });
    return { text: lines.join("\n"), data: result };
  }
}
