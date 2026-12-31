import type { Command } from "../command.ts";
import { AddCommand } from "./add.ts";
import { GuiCommand } from "./gui.ts";
import { LinkCommand } from "./link.ts";
import { ListCommand } from "./list.ts";
import { NewCommand } from "./new.ts";
import { ProgressiveLoadCommand } from "./progressive-load.ts";
import { RemoveCommand } from "./remove.ts";
import { ShowCommand } from "./show.ts";
import { SkillCommand } from "./skill.ts";
import { UnlinkCommand } from "./unlink.ts";
import { ValidateCommand } from "./validate.ts";

/** The registry. Adding a command means adding one class and one line here. */
export const commands: Command[] = [
  new NewCommand(),
  new ListCommand(),
  new ShowCommand(),
  new ValidateCommand(),
  new AddCommand(),
  new LinkCommand(),
  new UnlinkCommand(),
  new RemoveCommand(),
  new ProgressiveLoadCommand(),
  new SkillCommand(),
  new GuiCommand(),
];

export function findCommand(name: string): Command | undefined {
  return commands.find((command) => command.name === name || command.aliases.includes(name));
}
