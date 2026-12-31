import { Command, type CommandContext, type CommandOutput } from "../command.ts";
import { AGENT_IDS, AGENTS, type SkillRecord } from "../store.ts";
import { padColumn, truncate } from "../util.ts";

export function agentSummary(record: SkillRecord): string {
  const linked = AGENT_IDS.filter((agent) => record.links[agent] !== "none");
  const extra = record.project && !linked.includes("agents") ? ["project"] : [];
  return [...linked, ...extra].join(", ");
}

export class ListCommand extends Command {
  readonly name = "list";
  readonly summary = "List skills in the library, project and agent folders";
  override readonly aliases = ["ls"];
  override readonly usage = "local-skills list [options]";
  override readonly details =
    "Searches the library, the project `.agents/skills` folder and each supported agent folder.";
  override readonly examples = ["local-skills list", "local-skills list --json"];
  override readonly options = [];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const store = ctx.store;
    const skills = await store.listSkills();
    const data = {
      home: store.home,
      library: store.libraryDir,
      project: store.projectRoot,
      defaults: await store.defaultAgents(),
      skills,
    };
    if (skills.length === 0) {
      return {
        text: "No skills found. Run `local-skills new <name>` or `local-skills add <source>`.",
        data,
      };
    }
    const rows = skills.map((skill) => ({
      name: skill.name + (skill.valid ? "" : " (invalid)"),
      origin: skill.origin,
      links: agentSummary(skill) || "-",
      description: skill.description,
    }));
    const widths = {
      name: Math.max(4, ...rows.map((row) => row.name.length)) + 2,
      origin: Math.max(6, ...rows.map((row) => row.origin.length)) + 2,
      links: Math.max(5, ...rows.map((row) => row.links.length)) + 2,
    };
    const descriptionWidth = Math.max(20, 84 - widths.name - widths.origin - widths.links);
    const lines = [
      `${padColumn("NAME", widths.name)}${padColumn("ORIGIN", widths.origin)}${
        padColumn("LINKS", widths.links)
      }DESCRIPTION`,
      ...rows.map((row) =>
        `${padColumn(row.name, widths.name)}${padColumn(row.origin, widths.origin)}${
          padColumn(row.links, widths.links)
        }${truncate(row.description, descriptionWidth)}`
      ),
    ];
    const invalid = skills.filter((skill) => !skill.valid).length;
    if (invalid > 0) {
      lines.push("", `${invalid} invalid skill(s). Run \`local-skills validate\` for details.`);
    }
    return { text: lines.join("\n"), data };
  }
}

export { AGENTS };
