import type { OptionSpec } from "../args.ts";
import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { AGENT_IDS } from "../store.ts";

export class ShowCommand extends Command {
  readonly name = "show";
  readonly summary = "Show a skill's details, links and SKILL.md";
  override readonly aliases = ["info"];
  override readonly usage = "local-skills show <name> [options]";
  override readonly examples = [
    "local-skills show release-notes",
    "local-skills show release-notes --raw",
    "local-skills show release-notes --json",
  ];
  override readonly options: OptionSpec[] = [
    {
      name: "raw",
      type: "boolean",
      description: "Print the raw SKILL.md only",
    },
  ];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const name = ctx.args.requirePositional(0, "name");
    const detail = await ctx.store.getSkillDetail(name);
    if (ctx.args.boolean("raw")) {
      return { text: detail.raw, data: { name: detail.name, raw: detail.raw } };
    }
    const linkLines = AGENT_IDS.map((agent) => {
      const state = detail.links[agent];
      return `  ${agent}: ${state}${state === "none" ? "" : ` (${detail.linkPaths[agent]})`}`;
    });
    const lines = [
      `${detail.name} — ${detail.description || "(no description)"}`,
      `  origin: ${detail.origin}`,
      `  path: ${detail.path}`,
      `  validation: ${detail.valid ? "valid" : "invalid"}`,
      ...detail.errors.map((error) => `  error: ${error}`),
      ...detail.warnings.map((warning) => `  warning: ${warning}`),
      `  project link: ${detail.projectLink}`,
      "  links:",
      ...linkLines,
      "",
      "--- SKILL.md ---",
      detail.raw.trimEnd(),
    ];
    return { text: lines.join("\n"), data: detail };
  }
}
