import cron, { type ScheduledTask } from "node-cron";
import { getSchedules, saveSchedules } from "@/lib/storage";
import { executeBackup } from "@/lib/dump";
import { check } from "@/lib/errors";
import type { ScheduleItem } from "@/types";

// Instrumentation and route handlers can be bundled separately in a single Next.js process.
const shared = globalThis as typeof globalThis & {
  backupScheduler?: { initialized: boolean; tasks: Map<string, ScheduledTask[]> };
};
const state = shared.backupScheduler ??= { initialized: false, tasks: new Map<string, ScheduledTask[]>() };

export function compileScheduleToCrons(frequencyType: unknown, times: unknown, weekDays: unknown) {
  check(frequencyType === "hourly" || frequencyType === "daily" || frequencyType === "weekly", "Invalid frequency");
  let days: number[] | undefined;
  let hours: string[] | undefined;
  if (frequencyType === "weekly") {
    check(Array.isArray(weekDays) && weekDays.length && weekDays.every(d => Number.isInteger(d) && d >= 0 && d <= 6),
      "Select one or more weekdays (0-6)");
    days = [...new Set<number>(weekDays)].sort();
  }
  if (frequencyType !== "hourly") {
    check(Array.isArray(times) && times.length && times.every(t => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)),
      "Provide at least one valid time in HH:mm format");
    hours = [...new Set<string>(times)];
  }
  const cronExpressions = hours?.map(time => {
    const [hour, minute] = time.split(":").map(Number);
    return `${minute} ${hour} * * ${days?.join(",") || "*"}`;
  }) ?? ["0 * * * *"];
  check(cronExpressions.every(expr => cron.validate(expr)), "Invalid cron expression");
  return { frequencyType, times: hours, weekDays: days, cronExpressions, cronExpression: cronExpressions[0] } as const;
}

async function run(schedule: ScheduleItem) {
  try {
    await executeBackup({
      databases: schedule.databases, sourceFolders: schedule.sourceFolders, customBackupDir: schedule.backupDir,
      triggerType: "scheduled", scheduleName: schedule.name, scheduleId: schedule.id,
    });
    const schedules = getSchedules();
    const target = schedules.find(item => item.id === schedule.id);
    if (target) {
      target.lastRun = new Date().toISOString();
      saveSchedules(schedules);
    }
  } catch (error) {
    console.error("Scheduled backup failed", schedule.id, error);
  }
}

export function removeScheduleTask(id: string) {
  state.tasks.get(id)?.forEach(task => task.destroy());
  state.tasks.delete(id);
}

// Register replacements before dropping working tasks. Roll back if persistence fails.
export function syncScheduleTask(schedule: ScheduleItem, pending?: ScheduleItem[]) {
  const created: ScheduledTask[] = [];
  try {
    if (schedule.enabled) {
      const timezone = process.env.BACKUP_TIMEZONE?.trim() || undefined;
      const expressions = schedule.cronExpressions?.length ? schedule.cronExpressions : [schedule.cronExpression];
      for (const expr of new Set(expressions)) {
        check(expr && cron.validate(expr), "Invalid cron expression");
        created.push(cron.schedule(expr, () => run(schedule), { timezone }));
      }
    }
    if (pending) saveSchedules(pending);
  } catch (error) {
    created.forEach(task => task.destroy());
    throw error;
  }
  removeScheduleTask(schedule.id);
  if (created.length) state.tasks.set(schedule.id, created);
}

export function initScheduler(force = false) {
  if (state.initialized && !force) return;
  let rules;
  try {
    rules = getSchedules();
  } catch (error) {
    console.error("Could not load schedules", error);
    return;
  }
  for (const id of state.tasks.keys()) removeScheduleTask(id);
  for (const rule of rules) {
    try {
      syncScheduleTask(rule);
    } catch (error) {
      console.error("Could not register schedule", rule?.id, error);
    }
  }
  state.initialized = true;
}
