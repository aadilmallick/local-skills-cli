import { dirname } from "node:path";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    await Deno.stat(path);
    return true;
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return false;
    throw error;
  }
}

export async function lstatIfExists(path: string): Promise<Deno.FileInfo | undefined> {
  try {
    return await Deno.lstat(path);
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return undefined;
    throw error;
  }
}

export async function readTextIfExists(
  path: string,
): Promise<string | undefined> {
  try {
    return await Deno.readTextFile(path);
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return undefined;
    throw error;
  }
}

export async function writeTextFile(
  path: string,
  contents: string,
  mode?: number,
): Promise<void> {
  await Deno.mkdir(dirname(path), { recursive: true });
  await Deno.writeTextFile(path, contents);
  if (mode !== undefined) await restrictPermissions(path, mode);
}

/** Writes a file atomically: write a sibling temp file, then rename over the target. */
export async function writeAtomic(path: string, contents: string): Promise<void> {
  await Deno.mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${crypto.randomUUID()}`;
  await Deno.writeTextFile(temporary, contents);
  try {
    await Deno.rename(temporary, path);
  } catch (error) {
    await Deno.remove(temporary).catch(() => {});
    throw error;
  }
}

/** Best effort: Windows has no POSIX mode bits, and chmod can fail on exotic filesystems. */
export async function restrictPermissions(
  path: string,
  mode = 0o600,
): Promise<void> {
  if (Deno.build.os === "windows") return;
  try {
    await Deno.chmod(path, mode);
  } catch {
    // Best effort only.
  }
}

export async function removeFileIfExists(path: string): Promise<boolean> {
  try {
    await Deno.remove(path);
    return true;
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return false;
    throw error;
  }
}

/** Removes a path only when it is a symlink. Returns false when nothing was there. */
export async function removeSymlinkIfExists(path: string): Promise<boolean> {
  const info = await lstatIfExists(path);
  if (!info) return false;
  if (!info.isSymlink) return false;
  await Deno.remove(path);
  return true;
}

/**
 * Copies a directory tree. Skips `.git` and symlinks so a source repo cannot smuggle a link that
 * points outside its own tree.
 */
export async function copyDirectory(
  source: string,
  destination: string,
  skipNames: Set<string> = new Set([".git"]),
): Promise<void> {
  await Deno.mkdir(destination, { recursive: true });
  for await (const entry of Deno.readDir(source)) {
    if (skipNames.has(entry.name)) continue;
    const from = `${source}/${entry.name}`;
    const to = `${destination}/${entry.name}`;
    if (entry.isSymlink) continue;
    if (entry.isDirectory) {
      await copyDirectory(from, to, skipNames);
    } else if (entry.isFile) {
      await Deno.copyFile(from, to);
    }
  }
}

export function padColumn(text: string, width: number): string {
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

export function truncate(text: string, width: number): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  if (singleLine.length <= width) return singleLine;
  if (width <= 1) return singleLine.slice(0, width);
  return singleLine.slice(0, width - 1) + "…";
}

/** Reads all of stdin, then strips exactly one trailing newline (CRLF-aware). */
export async function readAllStdin(): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of Deno.stdin.readable) chunks.push(chunk);
  const decoder = new TextDecoder();
  let text = "";
  for (const chunk of chunks) text += decoder.decode(chunk, { stream: true });
  text += decoder.decode();
  if (text.endsWith("\r\n")) return text.slice(0, -2);
  if (text.endsWith("\n")) return text.slice(0, -1);
  return text;
}
