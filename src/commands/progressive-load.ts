import type { OptionSpec } from "../args.ts";
import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { AGENT_IDS } from "../store.ts";

/**
 * Tier 1 of progressive disclosure for agents: print only the frontmatter of every discovered
 * skill as JSON. The agent picks a skill by name, then reads it with `show` or `skill path`.
 */
export class ProgressiveLoadCommand extends Command {
  readonly name = "progressive-load";
  readonly summary = "Print all skill frontmatter as JSON for agents";
  override readonly usage = "local-skills progressive-load [options]";
  override readonly details =
    "Outputs name, description, path and link state for every discovered skill. The output is always JSON so an agent can pick the right skill without reading every SKILL.md.";
  override readonly examples = [
    "local-skills progressive-load",
    "local-skills progressive-load --all",
  ];
  override readonly options: OptionSpec[] = [
    {
      name: "all",
      type: "boolean",
      description: "Include invalid skills and their validation errors",
    },
  ];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const includeInvalid = ctx.args.boolean("all");
    const records = await ctx.store.listSkills();
    const skills = records
      .filter((record) => includeInvalid || record.valid)
      .map((record) => ({
        name: record.name,
        description: record.description,
        path: record.path,
        origin: record.origin,
        valid: record.valid,
        linked: AGENT_IDS.filter((agent) => record.links[agent] !== "none"),
        ...(includeInvalid ? { errors: record.errors } : {}),
      }));
    const data = {
      home: ctx.store.home,
      project: ctx.store.projectRoot,
      count: skills.length,
      skills,
    };
    return { text: JSON.stringify(data, null, 2), data };
  }
}
