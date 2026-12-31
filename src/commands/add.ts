import type { OptionSpec } from "../args.ts";
import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { type AgentId, requireAgentId } from "../store.ts";

export class AddCommand extends Command {
  readonly name = "add";
  readonly summary = "Install a skill from a folder or git repo into the library";
  override readonly aliases = ["install"];
  override readonly usage = "local-skills add <source> [options]";
  override readonly details =
    "Copies a skill, or every skill found in a repo, into the library. Then links each skill into your default agents unless --no-link is set.";
  override readonly examples = [
    "local-skills add ./my-skill",
    "local-skills add https://github.com/owner/repo",
    "local-skills add https://github.com/owner/repo/tree/main/skills/release-notes",
    "local-skills add ./repo --path skills/release-notes --agent claude --agent codex",
  ];
  override readonly options: OptionSpec[] = [
    {
      name: "path",
      type: "string",
      placeholder: "<subdir>",
      description: "Subfolder inside the source that holds the skill",
    },
    {
      name: "ref",
      type: "string",
      placeholder: "<git-ref>",
      description: "Git branch, tag or commit to clone",
    },
    {
      name: "agent",
      type: "string[]",
      placeholder: "<agent>",
      description: "Agent to link to (repeatable). Defaults to your configured agents",
    },
    {
      name: "no-link",
      type: "boolean",
      description: "Install into the library without linking to any agent",
    },
    {
      name: "force",
      type: "boolean",
      description: "Replace a skill that already exists in the library",
    },
  ];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const source = ctx.args.requirePositional(0, "source");
    const agentsGiven = ctx.args.list("agent").map(requireAgentId);
    const agents: AgentId[] | undefined = ctx.args.boolean("no-link")
      ? []
      : agentsGiven.length > 0
      ? agentsGiven
      : undefined;
    const result = await ctx.store.addSkills({
      source,
      subpath: ctx.args.string("path"),
      ref: ctx.args.string("ref"),
      force: ctx.args.boolean("force"),
      agents,
    });
    const lines: string[] = [];
    for (const installed of result.installed) {
      lines.push(`Installed ${installed.name} at ${installed.path}`);
      const linked = result.linked[installed.name] ?? [];
      if (linked.length > 0) lines.push(`  linked: ${linked.join(", ")}`);
      else if (agents !== undefined && agents.length === 0) {
        lines.push("  linked: none (--no-link)");
      }
    }
    for (const skip of result.skipped) {
      lines.push(`  skipped ${skip.name} → ${skip.target}: ${skip.reason}`);
    }
    return { text: lines.join("\n"), data: result };
  }
}
