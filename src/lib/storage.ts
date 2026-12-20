import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { BackupHistoryItem, ScheduleItem, SystemConfig, UserItem } from "@/types";

const dataDir = path.join(/* turbopackIgnore: true */ process.cwd(), "data");
const file = (name: string) => path.join(/* turbopackIgnore: true */ dataDir, name + ".json");

function write(name: string, value: unknown) {
  fs.mkdirSync(dataDir, { recursive: true });
  const target = file(name);
  const temp = `${target}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(value, null, 2), { flag: "wx", mode: 0o600 });
    fs.renameSync(temp, target);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}

// Only a missing file is a first run. Never replace unreadable or malformed data.
function read<T>(name: string, fallback: T): T {
  let data: string;
  try {
    data = fs.readFileSync(file(name), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    write(name, fallback);
    return fallback;
  }
  const value = JSON.parse(data);
  if (!value || typeof value !== "object" || Array.isArray(value) !== Array.isArray(fallback)) {
    throw new Error(`Invalid data in ${name}.json`);
  }
  return value;
}

export function listVersion(name: "history" | "schedules" | "users") {
  const stat = fs.statSync(file(name), { bigint: true, throwIfNoEntry: false });
  return stat && `W/"${name}-${stat.ino}-${stat.mtimeNs}-${stat.ctimeNs}-${stat.size}"`;
}

export const getSystemConfig = () => read<SystemConfig>("config", {
  defaultBackupDir: process.env.DEFAULT_BACKUP_DIR || "./backups",
  compressionEnabled: false, keepDays: 30,
});
export const saveSystemConfig = (config: SystemConfig) => write("config", config);
export const getSchedules = () => read<ScheduleItem[]>("schedules", []);
export const saveSchedules = (items: ScheduleItem[]) => write("schedules", items);
export const getUsers = () => read<UserItem[]>("users", []);
export const saveUsers = (users: UserItem[]) => write("users", users);
export const getHistory = () => read<BackupHistoryItem[]>("history", []);

export function addHistoryItem(item: BackupHistoryItem) {
  write("history", [item, ...getHistory()]);
}

export function deleteHistoryItem(id: string) {
  const list = getHistory();
  const index = list.findIndex(item => item.id === id);
  if (index < 0) return null;
  const [removed] = list.splice(index, 1);
  write("history", list);
  return removed;
}
