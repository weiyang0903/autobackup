import fs from "node:fs";
import path from "node:path";
import { ApiError, check } from "@/lib/errors";
import { defaultBackupDir } from "@/lib/db";

export function inside(root: string, target: string) {
  const relative = path.relative(root, target);
  return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}

export function getAllowedRoots(name: "ALLOWED_SOURCE_ROOTS" | "ALLOWED_BACKUP_ROOTS") {
  const value = process.env[name]?.trim();
  if (!value) return null;
  const roots = value.split(";").map(s => s.trim()).filter(Boolean).map(s => path.resolve(s));
  check(roots.length, "No valid directories in " + name);
  return roots;
}

// Resolve existing ancestors too, before creating any missing output directories.
function canonical(target: string) {
  let current = target;
  while (!fs.lstatSync(current, { throwIfNoEntry: false })) {
    const parent = path.dirname(current);
    check(parent !== current, "Directory root is unavailable");
    current = parent;
  }
  return path.join(fs.realpathSync.native(current), path.relative(current, target));
}

export function allowedPath(input: unknown, kind: "source" | "backup") {
  check(typeof input === "string" && input.trim() && !input.includes("\0"), "Invalid directory path");
  const target = path.resolve(/* turbopackIgnore: true */ input.trim());
  if (process.platform === "win32") {
    const parts = target.slice(path.parse(target).root.length).split(path.sep);
    check(!parts.some(part => /[. ]$|[:*?"<>|]/.test(part)), "Invalid Windows directory");
  }
  const roots = getAllowedRoots(kind === "source" ? "ALLOWED_SOURCE_ROOTS" : "ALLOWED_BACKUP_ROOTS");
  const root = roots?.find(dir => inside(dir, target));
  check(!roots || root, "Directory is outside the allowed " + kind + " roots");
  try {
    const real = canonical(target);
    check(!root || inside(canonical(root), real), "Directory link leaves the allowed root");
    return { target, real };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Cannot resolve directory " + target);
  }
}

export function validateTargets(databases: unknown = [], folders: unknown = [], backupDir: unknown = "") {
  check(Array.isArray(databases) && Array.isArray(folders), "Expected database and folder lists");
  check(databases.length || folders.length, "Select at least one database or source folder");
  for (const name of databases) {
    check(typeof name === "string" && /^[\w$-]{1,64}$/.test(name) && !name.startsWith("-"), "Invalid database name");
  }
  const output = allowedPath(backupDir === "" ? defaultBackupDir() : backupDir, "backup");
  const sourceFolders = folders.map(folder => {
    const source = allowedPath(folder, "source");
    check(!inside(source.real, output.real), "Source includes the backup destination");
    check(fs.statSync(source.target, { throwIfNoEntry: false })?.isDirectory(), "Source folder is missing or invalid");
    try {
      fs.accessSync(source.target, fs.constants.R_OK);
    } catch {
      throw new ApiError("Cannot read source folder " + source.target);
    }
    return source.target;
  });
  try {
    fs.mkdirSync(output.target, { recursive: true });
    fs.accessSync(output.target, fs.constants.W_OK);
  } catch {
    throw new ApiError("Cannot create or write backup directory " + output.target);
  }
  return {
    databases: [...new Set<string>(databases)], sourceFolders: [...new Set<string>(sourceFolders)],
    backupDir: output.target,
  };
}
