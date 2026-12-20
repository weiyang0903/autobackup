import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { promises as files } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { dumpPath, getDbConfig } from "@/lib/db";
import { ApiError, check } from "@/lib/errors";
import { addHistoryItem } from "@/lib/storage";
import { allowedPath, inside, validateTargets } from "@/lib/validation";
import type { BackupHistoryItem, BackupTriggerType } from "@/types";

type BackupOptions = {
  databases?: string[];
  sourceFolders?: string[];
  customBackupDir?: string;
  triggerType: BackupTriggerType;
  scheduleName?: string | null;
  scheduleId?: string | null;
  triggeredBy?: string | null;
};

function destination(targets: ReturnType<typeof validateTargets>, date: string, time: string, options: BackupOptions) {
  const { backupDir: root, sourceFolders } = targets;
  const manual = options.triggerType === "manual";
  const name = [options.scheduleName || "schedule", options.scheduleId || "unknown"].join("_");
  const folder = manual ? "Immediate_Manual_Export" : name.replace(/[/\\?%*:|"<>\s\x00-\x1f]/g, "_");
  const parent = path.join(root, folder, date);
  const { real } = allowedPath(parent, "backup");
  const expected = path.join(fs.realpathSync.native(root), folder, date);
  check(path.relative(expected, real) === "", "Backup path has been redirected");
  for (const source of sourceFolders) {
    check(!inside(fs.realpathSync.native(source), real), "Source includes the generated backup path");
  }
  fs.mkdirSync(parent, { recursive: true });
  if (manual) return parent;
  let dir = path.join(parent, time);
  if (fs.lstatSync(dir, { throwIfNoEntry: false })) dir += "_" + randomUUID();
  fs.mkdirSync(dir);
  return dir;
}

async function copyFolder(source: string, target: string): Promise<number> {
  await files.mkdir(target);
  let bytes = 0;
  for (const entry of await files.readdir(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      bytes += await copyFolder(from, to);
    } else {
      check(entry.isFile(), "Unsupported link or special file in source: " + from, 500);
      await files.copyFile(from, to, fs.constants.COPYFILE_EXCL);
      bytes += (await files.stat(to)).size;
    }
  }
  return bytes;
}

async function dumpDatabase(name: string, dir: string, stamp: string) {
  const config = getDbConfig();
  const executable = dumpPath();
  check(fs.existsSync(/* turbopackIgnore: true */ executable), "mysqldump executable not found: " + executable, 500);
  const args = [
    "--host=" + config.host, "--port=" + config.port, "--user=" + config.user,
    "--routines", "--triggers", "--single-transaction", name,
  ];
  const temp = path.join(dir, randomUUID() + ".sql.tmp");
  const env = { ...process.env };
  for (const key of ["SESSION_SECRET", "INITIAL_ADMIN_PASSWORD", "DB_PASSWORD"]) delete env[key];
  const child = spawn(executable, args, { windowsHide: true, env: { ...env, MYSQL_PWD: config.password } });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", chunk => { stderr = (stderr + chunk).slice(-4096); });
  let spawnError: Error | undefined;
  child.on("error", error => { spawnError = error; });
  const closed = new Promise<number | null>(resolve => child.once("close", resolve));
  const output = fs.createWriteStream(temp, { flags: "wx", mode: 0o600 });
  try {
    await pipeline(child.stdout, output);
    const code = await closed;
    if (spawnError) throw spawnError;
    check(code === 0, stderr.trim() || "mysqldump failed for " + name, 500);
    check(output.bytesWritten, "mysqldump returned an empty file for " + name, 500);

    // No await between collision check and publication in the single scheduler process.
    const base = path.join(dir, name + "_" + stamp);
    let file = base + ".sql";
    if (fs.lstatSync(file, { throwIfNoEntry: false })) file = base + "_" + randomUUID() + ".sql";
    fs.renameSync(temp, file);
    return { file, bytes: output.bytesWritten };
  } catch (error) {
    if (child.exitCode === null) child.kill();
    await closed;
    await files.rm(temp, { force: true });
    throw error;
  }
}

export async function executeBackup(options: BackupOptions): Promise<BackupHistoryItem> {
  const start = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = [start.getFullYear(), pad(start.getMonth() + 1), pad(start.getDate())].join("-");
  const time = [start.getHours(), start.getMinutes(), start.getSeconds()].map(pad);
  const { triggerType, scheduleName, triggeredBy = null } = options;
  const filePaths: string[] = [];
  const copiedFolderNames: string[] = [];
  let { databases = [], sourceFolders = [] } = options;
  let targetDirectory: string | undefined;
  let prefix = "";
  let fileSize = 0;
  let failure: Error | undefined;
  try {
    const targets = validateTargets(databases, sourceFolders, options.customBackupDir);
    ({ databases, sourceFolders } = targets);
    targetDirectory = destination(targets, date, time.join("_"), options);
    prefix = path.relative(targets.backupDir, targetDirectory).split(path.sep).join("/") + "/";
    for (const source of sourceFolders) {
      const base = path.basename(source) || "drive";
      let name = base;
      for (let n = 2; fs.lstatSync(path.join(/* turbopackIgnore: true */ targetDirectory, name), { throwIfNoEntry: false }); n++) {
        name = base + "_" + n;
      }
      copiedFolderNames.push(name);
      fileSize += await copyFolder(source, path.join(/* turbopackIgnore: true */ targetDirectory, name));
    }
    for (const name of databases) {
      const dump = await dumpDatabase(name, targetDirectory, date + "_" + time.join(""));
      filePaths.push(dump.file);
      fileSize += dump.bytes;
    }
  } catch (error) {
    if (triggerType === "manual" && error instanceof ApiError && error.status === 400) throw error;
    failure = error instanceof Error ? error : new Error(String(error));
  }
  const names = filePaths.length ? filePaths.map(file => path.basename(file)) : [...databases, ...copiedFolderNames];
  const item: BackupHistoryItem = {
    id: "b_" + randomUUID(), timestamp: start.toISOString(), triggerType, scheduleName, triggeredBy,
    databases, sourceFolders, filePaths, copiedFolderNames, targetDirectory, hasFolders: !!sourceFolders.length,
    filePath: filePaths[0] || targetDirectory || "",
    fileName: prefix + (filePaths.length === 1 ? names[0] : "[" + names.join(", ") + "]"),
    fileSize, durationMs: Date.now() - start.getTime(), status: failure ? "FAILED" : "SUCCESS",
    errorMessage: failure?.message ?? null,
  };
  addHistoryItem(item);
  if (failure) throw new ApiError(failure.message, 500);
  return item;
}
