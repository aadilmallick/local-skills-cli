import { basename, join } from "node:path";
import { lstatIfExists, readTextIfExists } from "./util.ts";

export const SKILL_FILENAME = "SKILL.md";
export const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_NAME_LENGTH = 64;
export const MAX_DESCRIPTION_LENGTH = 1024;

export interface ParsedSkillMd {
  hasFrontmatter: boolean;
  name: string | null;
  description: string | null;
  body: string;
  raw: string;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
  }
  return trimmed;
}

/** Parses the minimal YAML frontmatter that agent skills use: `name` and `description`. */
export function parseSkillMd(rawText: string): ParsedSkillMd {
  const raw = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = raw.split("\n");
  if (lines[0]?.trim() !== "---") {
    return { hasFrontmatter: false, name: null, description: null, body: raw.trim(), raw };
  }
  let end = -1;
  for (let index = 1; index < lines.length; index++) {
    if (lines[index].trim() === "---") {
      end = index;
      break;
    }
  }
  if (end === -1) {
    return { hasFrontmatter: false, name: null, description: null, body: raw.trim(), raw };
  }
  let name: string | null = null;
  let description: string | null = null;
  for (const line of lines.slice(1, end)) {
    const match = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = unquote(match[2]);
    if (key === "name") name = value;
    if (key === "description") description = value;
  }
  return {
    hasFrontmatter: true,
    name,
    description,
    body: lines.slice(end + 1).join("\n").trim(),
    raw,
  };
}

export interface SkillValidation {
  /** Folder name, or the path when the folder is unreadable. */
  name: string;
  path: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
  description: string;
  frontmatterName: string | null;
  raw: string;
  body: string;
}

export function validateFrontmatter(
  parsed: ParsedSkillMd,
  folderName: string,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!parsed.hasFrontmatter) {
    errors.push("SKILL.md must start with YAML frontmatter between --- lines.");
    return { errors, warnings };
  }
  if (parsed.name === null || parsed.name === "") {
    errors.push("Frontmatter is missing `name`.");
  } else if (parsed.name.length > MAX_NAME_LENGTH) {
    errors.push(`Frontmatter name is longer than ${MAX_NAME_LENGTH} characters.`);
  } else if (!NAME_PATTERN.test(parsed.name)) {
    errors.push(
      `Frontmatter name "${parsed.name}" must use lowercase letters, digits and single hyphens.`,
    );
  } else if (parsed.name !== folderName) {
    errors.push(`Frontmatter name "${parsed.name}" does not match folder "${folderName}".`);
  }
  if (parsed.description === null || parsed.description === "") {
    errors.push("Frontmatter is missing `description`.");
  } else if (parsed.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(
      `Frontmatter description is longer than ${MAX_DESCRIPTION_LENGTH} characters.`,
    );
  }
  if (parsed.body.trim() === "") {
    warnings.push("SKILL.md has no instructions after the frontmatter.");
  }
  return { errors, warnings };
}

/** Validates a skill folder: `SKILL.md` exists, frontmatter is valid, name matches the folder. */
export async function validateSkillDir(dir: string): Promise<SkillValidation> {
  const folder = basename(dir);
  const file = join(dir, SKILL_FILENAME);
  const errors: string[] = [];
  const warnings: string[] = [];

  const info = await lstatIfExists(dir);
  if (!info) {
    return {
      name: folder,
      path: dir,
      valid: false,
      errors: [`Folder not found: ${dir}`],
      warnings,
      description: "",
      frontmatterName: null,
      raw: "",
      body: "",
    };
  }
  const raw = await readTextIfExists(file);
  if (raw === undefined) {
    return {
      name: folder,
      path: dir,
      valid: false,
      errors: [`Missing ${SKILL_FILENAME} in ${dir}.`],
      warnings,
      description: "",
      frontmatterName: null,
      raw: "",
      body: "",
    };
  }
  const parsed = parseSkillMd(raw);
  const checked = validateFrontmatter(parsed, folder);
  errors.push(...checked.errors);
  warnings.push(...checked.warnings);
  return {
    name: parsed.name ?? folder,
    path: dir,
    valid: errors.length === 0,
    errors,
    warnings,
    description: parsed.description ?? "",
    frontmatterName: parsed.name,
    raw: parsed.raw,
    body: parsed.body,
  };
}

/** Renders a starter SKILL.md for `local-skills new`. */
export function renderSkillTemplate(name: string, description?: string): string {
  const title = name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  const summary = description?.trim() ||
    "TODO: Describe what this skill does and when an agent should use it.";
  return [
    "---",
    `name: ${name}`,
    `description: ${summary}`,
    "---",
    "",
    `# ${title}`,
    "",
    "## When to use",
    "",
    "Describe the situations where this skill applies.",
    "",
    "## Instructions",
    "",
    "1. Explain the first step.",
    "2. Add the commands, checks and examples an agent needs.",
    "",
    "## References",
    "",
    "Link any supporting files that live next to this SKILL.md.",
    "",
  ].join("\n");
}
