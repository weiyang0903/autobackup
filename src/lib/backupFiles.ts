import fs from "node:fs";
import path from "node:path";
import { getHistory } from "@/lib/storage";
import { allowedPath } from "@/lib/validation";
import { check } from "@/lib/errors";
import type { BackupHistoryItem } from "@/types";

export function findBackup(id: string | null, history = getHistory()) {
  check(id, "Backup ID is required");
  const item = history.find(row => row.id === id);
  check(item, "Backup record not found", 404);
  return item;
}

// Legacy records may only have filePath. Never expand a shared parent into an archive.
function recordedPaths(item: BackupHistoryItem) {
  const { filePath, targetDirectory } = item;
  const dir = targetDirectory || (fs.statSync(filePath, { throwIfNoEntry: false })?.isDirectory()
    ? filePath : path.dirname(filePath));
  const folderNames = item.copiedFolderNames ?? item.sourceFolders?.map(src => path.basename(src)) ?? [];
  const sql = item.filePaths?.length ? item.filePaths : filePath && filePath !== dir ? [filePath] : [];
  const entries = [
    ...sql.map(file => ({ file, folder: false })),
    ...folderNames.map(name => ({ file: path.join(dir, name), folder: true })),
  ];
  return { dir, entries };
}

export function backupFiles(item: BackupHistoryItem) {
  const { dir, entries } = recordedPaths(item);
  const { real } = allowedPath(dir, "backup");
  const depth = item.triggerType === "manual" ? 2 : 3;
  const root = item.targetDirectory ? path.resolve(dir, "../".repeat(depth)) : dir;
  const expected = path.join(allowedPath(root, "backup").real, path.relative(root, dir));
  check(path.relative(expected, real) === "", "Backup path has been redirected", 409);
  const files = entries.map(entry => {
    const { file, folder } = entry;
    check(path.relative(dir, path.dirname(file)) === "" && (folder || /\.sql$/i.test(file)),
      "Unexpected path in backup record", 409);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    check(!stat || (folder ? stat.isDirectory() : stat.isFile()), "Unexpected backup file type", 409);
    return { ...entry, exists: !!stat, name: path.basename(file) };
  });
  return { dir, files };
}

export async function removeBackupFiles(item: BackupHistoryItem, history: BackupHistoryItem[]) {
  if (!item.targetDirectory && !item.filePath) return;
  const { dir, files } = backupFiles(item);
  const manual = item.triggerType === "manual";
  const date = manual ? dir : path.dirname(dir);
  const group = path.dirname(date);
  const standard = /^\d{4}-\d{2}-\d{2}$/.test(path.basename(date)) &&
    (manual ? path.basename(group) === "Immediate_Manual_Export" : /^\d\d_\d\d_\d\d(?:_[\da-f-]+)?$/.test(path.basename(dir)));
  check(standard || (!item.targetDirectory && files.every(file => !file.folder)), "Unexpected backup layout", 409);

  // Older versions could issue the same file name to two exports in one second.
  const shared = history.filter(row => row !== item && row.filePath &&
    path.relative(row.targetDirectory || path.dirname(row.filePath), dir) === "")
    .flatMap(row => recordedPaths(row).entries);
  for (const { file, folder, exists } of files) {
    if (!exists || shared.some(entry => path.relative(entry.file, file) === "")) continue;
    if (folder) await fs.promises.rm(file, { recursive: true });
    else await fs.promises.unlink(file);
  }
  if (!standard) return;
  // Only remove known levels when empty, never the configured root or unrelated files.
  for (const parent of new Set([dir, date, group])) {
    try {
      await fs.promises.rmdir(parent);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOTEMPTY" || code === "EEXIST") break;
      if (code !== "ENOENT") throw error;
    }
  }
}
