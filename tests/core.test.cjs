const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { load, request, route, token } = require("./fixture.cjs");
const storage = load("@/lib/storage.ts");
const schedules = route("schedules");
const history = route("history");

test("invalid JSON is a client error and a damaged store is never replaced", async t => {
  const logged = t.mock.method(console, "error", () => {});
  fs.writeFileSync("data/history.json", "{");
  const result = await history.GET(request("history"));
  assert.equal(result.status, 500);
  assert.equal(logged.mock.callCount(), 1);
  assert.throws(() => storage.addHistoryItem({ id: "new" }));
  assert.equal(fs.readFileSync("data/history.json", "utf8"), "{");
  assert.equal((await schedules.POST(request("schedules", "POST", "{"))).status, 400);
});

test("only changed history is sent, and authentication runs before revalidation", async () => {
  fs.writeFileSync("data/history.json", "[]");
  const res = await history.GET(request("history"));
  const tag = res.headers.get("etag");
  assert.ok(tag);
  const read = cookie => history.GET(request("history", "GET", undefined, cookie, { "If-None-Match": tag }));
  assert.equal((await read("")).status, 401);
  assert.equal((await read(token)).status, 304);
  storage.addHistoryItem({ id: "second" });
  assert.equal((await read(token)).status, 200);
});

test("schedule creation validates shapes, times, days and paths before saving", async () => {
  const base = { enabled: false, name: "Weekly", databases: ["shop"], frequencyType: "weekly", times: ["09:00"], weekDays: [1] };
  for (const patch of [
    { frequencyType: "sometimes" }, { databases: "shop" }, { times: [["09:00"]] }, { weekDays: [2.5] },
    { times: ["24:00"] }, { times: [] }, { weekDays: [] }, { databases: [] }, { backupDir: "../outside" },
    { databases: ["--version"] }, { databases: [null] }, { sourceFolders: "not-an-array" },
  ]) {
    const res = await schedules.POST(request("schedules", "POST", { ...base, ...patch }));
    assert.equal(res.status, 400, JSON.stringify(patch));
  }
});

test("partial edits recompile cron, preserve unrelated fields and prevent recursion", async () => {
  fs.mkdirSync("inputs/uploads", { recursive: true });
  const create = { name: "Assets", sourceFolders: ["inputs/uploads"], frequencyType: "weekly",
    times: ["09:00"], weekDays: [5, 1, 5], enabled: false };
  const { schedule } = await (await schedules.POST(request("schedules", "POST", create))).json();
  assert.deepEqual(schedule.cronExpressions, ["0 9 * * 1,5"]);
  const put = patch => schedules.PUT(request("schedules", "PUT", { id: schedule.id, ...patch }));
  const { schedule: changed } = await (await put({ times: ["00:00", "23:59", "00:00"] })).json();
  assert.deepEqual(changed.cronExpressions, ["0 0 * * 1,5", "59 23 * * 1,5"]);
  assert.equal(changed.enabled, false);
  process.env.ALLOWED_BACKUP_ROOTS = "./backups;./inputs";
  try {
    assert.equal((await put({ backupDir: "inputs/uploads/nested" })).status, 400);
    assert.equal(fs.existsSync("inputs/uploads/nested"), false);
  } finally {
    process.env.ALLOWED_BACKUP_ROOTS = "./backups";
  }
});

test("a failed disk deletion keeps the record for retry", async () => {
  const targetDirectory = path.resolve("backups/Immediate_Manual_Export/2026-01-01");
  const filePath = path.join(targetDirectory, "shop_2026-01-01_010101.sql");
  fs.mkdirSync(filePath, { recursive: true });
  const item = { id: "broken", filePath, targetDirectory, triggerType: "manual", databases: ["shop"] };
  fs.writeFileSync("data/history.json", JSON.stringify([item]));
  const remove = () => history.DELETE(request("history?id=broken&deleteFile=true", "DELETE"));
  assert.ok((await remove()).status >= 400);
  assert.deepEqual(storage.getHistory(), [item]);
  fs.rmdirSync(filePath);
  assert.equal((await remove()).status, 200);
  assert.deepEqual(storage.getHistory(), []);
  assert.ok(fs.existsSync("backups"));
});

test("legacy exports sharing a SQL file keep it until the last reference is removed", async () => {
  const targetDirectory = path.resolve("backups/Immediate_Manual_Export/2026-01-02");
  const filePath = path.join(targetDirectory, "shop_2026-01-02_010101.sql");
  fs.mkdirSync(targetDirectory, { recursive: true });
  fs.writeFileSync(filePath, "restore me");
  const items = ["first", "last"].map(id => ({ id, triggerType: "manual", filePath, targetDirectory }));
  fs.writeFileSync("data/history.json", JSON.stringify(items));
  for (const { id } of items) {
    assert.equal((await history.DELETE(request("history?id=" + id + "&deleteFile=true", "DELETE"))).status, 200);
    assert.equal(fs.existsSync(filePath), id === "first");
  }
});

test("scheduler reloads do not leak tasks and toggling preserves legacy cron", async () => {
  const cron = require("node-cron");
  const { initScheduler } = load("@/lib/scheduler.ts");
  const rule = { id: "legacy", name: "Old", enabled: true, cronExpression: "2 4 * * *",
    sourceFolders: ["inputs"], databases: [], backupDir: "backups" };
  storage.saveSchedules([rule]);
  try {
    initScheduler(true);
    initScheduler();
    assert.equal(cron.getTasks().size, 1);
    await [...cron.getTasks().values()][0].execute();
    assert.ok(storage.getSchedules()[0].lastRun);
    for (const enabled of [false, true]) {
      const res = await schedules.PUT(request("schedules", "PUT", { id: rule.id, enabled }));
      assert.equal(res.status, 200);
      assert.equal(cron.getTasks().size, Number(enabled));
    }
    assert.equal((await schedules.DELETE(request("schedules?id=legacy", "DELETE"))).status, 200);
    assert.equal(cron.getTasks().size, 0);
  } finally {
    storage.saveSchedules([]);
    initScheduler(true);
  }
});
