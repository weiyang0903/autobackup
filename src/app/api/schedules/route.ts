import { randomUUID } from "node:crypto";
import { authenticated, listEndpoint, readBody } from "@/lib/api";
import { check } from "@/lib/errors";
import { compileScheduleToCrons, removeScheduleTask, syncScheduleTask } from "@/lib/scheduler";
import { getSchedules, saveSchedules } from "@/lib/storage";
import { validateTargets } from "@/lib/validation";
import type { ScheduleItem } from "@/types";

export const GET = listEndpoint("schedules");

function findSchedule(list: ScheduleItem[], id: unknown) {
  check(typeof id === "string" && id, "Schedule ID is required");
  const item = list.find(rule => rule.id === id);
  check(item, "Schedule rule not found", 404);
  return item;
}

function save(edit: boolean) {
  return authenticated(async req => {
    const body = await readBody(req);
    const list = getSchedules();
    const existing = edit ? findSchedule(list, body.id) : undefined;
    const { name, enabled = true, databases, sourceFolders, backupDir, frequencyType = "hourly", times, weekDays } =
      { ...existing, ...body };
    check(typeof name === "string" && name.trim(), "Schedule name is required");
    check(typeof enabled === "boolean", "Invalid enabled flag");

    // A pause must still work if a source disk is offline. Retain legacy custom cron rules on toggles.
    const changed = (...keys: string[]) => keys.some(key => Object.hasOwn(body, key));
    const timing = existing && !changed("frequencyType", "times", "weekDays")
      ? existing : compileScheduleToCrons(frequencyType, times, weekDays);
    const targets = existing && !changed("databases", "sourceFolders", "backupDir") && !(enabled && !existing.enabled)
      ? existing : validateTargets(databases, sourceFolders, backupDir);
    const schedule: ScheduleItem = {
      ...existing, id: existing?.id ?? "sched_" + randomUUID(), name: name.trim(), enabled,
      createdAt: existing?.createdAt ?? new Date().toISOString(), lastRun: existing?.lastRun ?? null,
      databases: targets.databases, sourceFolders: targets.sourceFolders?.length ? targets.sourceFolders : undefined,
      backupDir: targets.backupDir, frequencyType: timing.frequencyType, times: timing.times, weekDays: timing.weekDays,
      cronExpression: timing.cronExpression, cronExpressions: timing.cronExpressions,
    };
    if (existing) list[list.indexOf(existing)] = schedule;
    else list.push(schedule);
    syncScheduleTask(schedule, list);
    return { success: true, schedule };
  });
}

export const POST = save(false);
export const PUT = save(true);

export const DELETE = authenticated(req => {
  const list = getSchedules();
  const target = findSchedule(list, req.nextUrl.searchParams.get("id"));
  saveSchedules(list.filter(item => item !== target));
  removeScheduleTask(target.id);
  return { success: true };
});
