import { authenticated, readBody } from "@/lib/api";
import { executeBackup } from "@/lib/dump";
import { check } from "@/lib/errors";

export const POST = authenticated(async (req, user) => {
  const { databases, customBackupDir } = await readBody(req);
  check(Array.isArray(databases) && databases.length, "Select at least one database to back up");
  check(customBackupDir === undefined || typeof customBackupDir === "string", "Invalid backup directory");
  const item = await executeBackup({ databases, customBackupDir, triggerType: "manual", triggeredBy: user.username });
  return { success: true, item };
});
