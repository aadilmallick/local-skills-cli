import type { OptionSpec } from "../args.ts";
import { Command, type CommandContext, type CommandOutput } from "../command.ts";

export class NewCommand extends Command {
  readonly name = "new";
  readonly summary = "Create a new skill in the library";
  override readonly aliases = ["create"];
  override readonly usage = "local-skills new <name> [options]";
  override readonly details =
    "Creates SKILL.md with valid frontmatter in the library. Run `local-skills link <name>` to link it to your agents.";
  override readonly examples = [
    "local-skills new release-notes",
    'local-skills new release-notes --description "Write release notes from git history"',
  ];
  override readonly options: OptionSpec[] = [
    {
      name: "description",
      type: "string",
      placeholder: "<text>",
      description: "Description for the SKILL.md frontmatter",
    },
    {
      name: "force",
      type: "boolean",
      description: "Overwrite an existing skill with the same name",
    },
  ];

  async execute(ctx: CommandContext): Promise<CommandOutput> {
    const name = ctx.args.requirePositional(0, "name");
    const created = await ctx.store.newSkill(name, {
      description: ctx.args.string("description"),
      force: ctx.args.boolean("force"),
    });
    return {
      text: [
        `Created skill ${created.name} at ${created.path}`,
        `Next: local-skills link ${created.name}`,
      ].join("\n"),
      data: created,
    };
  }
}
