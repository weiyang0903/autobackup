import { authenticated, listEndpoint } from "@/lib/api";
import { findBackup, removeBackupFiles } from "@/lib/backupFiles";
import { ApiError, check } from "@/lib/errors";
import { deleteHistoryItem, getHistory } from "@/lib/storage";

export const GET = listEndpoint("history");

export const DELETE = authenticated(async req => {
  const params = req.nextUrl.searchParams;
  const list = getHistory();
  const item = findBackup(params.get("id"), list);
  if (params.get("deleteFile") === "true") {
    try {
      await removeBackupFiles(item, list);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      console.error("Backup cleanup failed", item.id, error);
      throw new ApiError("Could not remove all files. The record was kept. Check file permissions and retry.", 500);
    }
  }
  const removed = deleteHistoryItem(item.id);
  check(removed, "History record not found", 404);
  return { success: true, removed };
}, true);
