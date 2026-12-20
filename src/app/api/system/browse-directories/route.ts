import fs from "node:fs/promises";
import path from "node:path";
import { authenticated } from "@/lib/api";
import { allowedPath, getAllowedRoots, inside } from "@/lib/validation";
import { check } from "@/lib/errors";

async function drives() {
  if (process.platform !== "win32") return [process.cwd()];
  const paths = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", letter => letter + ":\\");
  const readable = await Promise.allSettled(paths.map(dir => fs.access(dir, fs.constants.R_OK)));
  return paths.filter((_, i) => readable[i].status === "fulfilled");
}

export const GET = authenticated(async req => {
  const roots = getAllowedRoots("ALLOWED_SOURCE_ROOTS");
  const start = roots?.[0] || process.cwd();
  const requested = req.nextUrl.searchParams.get("path")?.trim();
  const { target } = allowedPath(requested || start, "source");
  const entries = await fs.readdir(target, { withFileTypes: true }).catch(() => null);
  check(entries, "Directory does not exist or cannot be read");
  const parent = path.dirname(target);
  const sort = new Intl.Collator(undefined, { sensitivity: "base" });
  return {
    success: true, currentPath: target, drives: roots || await drives(), restricted: !!roots,
    parentPath: parent !== target && (!roots || roots.some(root => inside(root, parent))) ? parent : null,
    directories: entries.filter(entry => entry.isDirectory() && !/^[.$]/.test(entry.name))
      .map(({ name }) => ({ name, path: path.join(target, name) })).sort((a, b) => sort.compare(a.name, b.name)),
  };
});
