const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const child = require("node:child_process");
const { request, route, load } = require("./fixture.cjs");
const { executeBackup } = load("@/lib/dump.ts");
const { getHistory } = load("@/lib/storage.ts");
const scheduled = { triggerType: "scheduled", scheduleName: "Assets", scheduleId: "test" };
const remove = id => route("history").DELETE(request("history?id=" + id + "&deleteFile=true", "DELETE"));
const download = id => route("backup/download").GET(request("backup/download?id=" + id));

test("distinct folders with identical names survive copying and ZIP, including empty directories", async () => {
  const sourceFolders = ["inputs/a/public", "inputs/b/public"];
  for (const folder of sourceFolders) fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync("inputs/a/public/name.txt", "abc");
  const item = await executeBackup({ ...scheduled, sourceFolders });
  assert.equal(item.fileSize, 3);
  assert.deepEqual(item.copiedFolderNames, ["public", "public_2"]);
  const res = await download(item.id);
  assert.equal(res.status, 200);
  const zip = Buffer.from(await res.arrayBuffer());
  assert.equal(zip.subarray(0, 2).toString(), "PK");
  assert.ok(zip.includes("public/name.txt"));
  assert.ok(zip.includes("public_2/"));
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  const cancelled = await download(item.id);
  await cancelled.body.cancel();
  assert.equal((await remove(item.id)).status, 200);
  assert.ok(!fs.existsSync(item.filePath));
  assert.ok(fs.existsSync("inputs/a/public/name.txt"));
});

test("invalid source, failed executable and invalid manual payloads", async () => {
  await assert.rejects(executeBackup({ ...scheduled, sourceFolders: ["inputs/gone"] }));
  assert.equal(getHistory()[0].status, "FAILED");
  assert.equal((await remove(getHistory()[0].id)).status, 200);
  const manual = route("backup/manual");
  for (const databases of [[], null, "shop", ["--version"], ["a/b"]]) {
    assert.equal((await manual.POST(request("backup/manual", "POST", { databases }))).status, 400);
  }
  await assert.rejects(executeBackup({ databases: ["shop"], triggerType: "manual" }), /not found/);
  assert.equal(getHistory()[0].triggeredBy, null);
  assert.equal((await download(getHistory()[0].id)).status, 404);
});

test("streamed dumps never overwrite a concurrent export or include unrelated files", async t => {
  const spawn = child.spawn;
  process.env.MYSQLDUMP_PATH = process.execPath;
  process.env.DB_PASSWORD = "test-only-secret";
  t.mock.method(child, "spawn", (exe, args, opts) => {
    assert.ok(!args.join(" ").includes(process.env.DB_PASSWORD));
    assert.equal(opts.env.MYSQL_PWD, process.env.DB_PASSWORD);
    assert.equal(opts.env.SESSION_SECRET, undefined);
    const db = args.at(-1);
    const script = db === "bad" ? "process.exit(2)" : db === "empty" ? "" : "process.stdout.write('SQL')";
    return spawn(process.execPath, ["-e", script], opts);
  });
  const manual = route("backup/manual");
  const backup = async databases => {
    const res = await manual.POST(request("backup/manual", "POST", { databases }));
    const data = await res.json();
    assert.equal(res.status, 200, data.error);
    return data.item;
  };
  const [first, second] = await Promise.all([backup(["shop", "shop"]), backup(["shop", "sales"])]);
  assert.notEqual(first.filePath, second.filePath);
  assert.equal(first.fileSize, 3);
  assert.equal(second.fileSize, 6);
  assert.equal(second.triggeredBy, "admin");
  const zip = Buffer.from(await (await download(first.id)).arrayBuffer());
  assert.ok(zip.includes(path.basename(first.filePath)));
  assert.ok(!zip.includes(path.basename(second.filePath)));
  await assert.rejects(executeBackup({ databases: ["bad"], triggerType: "manual" }), /failed/);
  await assert.rejects(executeBackup({ databases: ["empty"], triggerType: "manual" }), /empty file/);
  assert.ok(!fs.readdirSync(first.targetDirectory).some(name => name.endsWith(".tmp")));
  assert.equal((await remove(first.id)).status, 200);
  assert.equal(fs.readFileSync(second.filePath, "utf8"), "SQL");
  fs.unlinkSync(second.filePaths[1]);
  assert.equal((await download(second.id)).status, 404);
  assert.equal((await remove(second.id)).status, 200);
});

test("source roots apply to browsing, junctions, prefixes and recursion", async () => {
  const { validateTargets, inside } = load("@/lib/validation.ts");
  const browse = route("system/browse-directories");
  const res = await browse.GET(request("system/browse-directories"));
  assert.equal((await res.json()).parentPath, null);
  assert.equal((await browse.GET(request("system/browse-directories?path=.."))).status, 400);
  assert.equal(inside("inputs", "inputs2"), false);
  assert.equal(inside("inputs", "inputs/..data"), true);
  fs.mkdirSync("outside");
  fs.symlinkSync(path.resolve("outside"), "inputs/link", "junction");
  assert.throws(() => validateTargets([], ["inputs/link"]));
  assert.throws(() => validateTargets([], ["inputs/missing"]));
  fs.symlinkSync(path.resolve("outside"), "backups/link", "junction");
  assert.throws(() => validateTargets(["shop"], [], "backups/link/new"));
  assert.ok(!fs.existsSync("outside/new"));
});

test("the generated schedule directory cannot recursively contain itself", async () => {
  process.env.ALLOWED_SOURCE_ROOTS = "./backups";
  fs.mkdirSync("backups/Assets_test", { recursive: true });
  try {
    await assert.rejects(executeBackup({ ...scheduled, sourceFolders: ["backups/Assets_test"] }), /generated backup path/);
    assert.deepEqual(fs.readdirSync("backups/Assets_test"), []);
  } finally {
    process.env.ALLOWED_SOURCE_ROOTS = "./inputs";
  }
});

test("metadata queries stay constant while retaining empty schemas and missing statistics", async t => {
  const mysql = require("mysql2/promise");
  const { listDatabases } = load("@/lib/db.ts");
  let calls = 0, closed = 0;
  t.mock.method(mysql, "createConnection", async () => ({
    query: async (sql, values) => {
      calls++;
      if (sql === "SHOW DATABASES") {
        const rows = Array.from({ length: 250 }, (_, i) => ({ Database: "shop_" + i }));
        return [[...rows, { Database: "mysql" }]];
      }
      if (values[0].includes("mysql")) throw new Error("Metadata unavailable");
      assert.equal(values[0].length, 250);
      return [[{ db: "shop_1", total: 3, bytes: "4567" }]];
    },
    end: async () => { closed++; },
  }));
  const list = await listDatabases();
  assert.equal(list.length, 250);
  assert.equal(list[0].tableCount, 0);
  assert.equal(list[1].sizeBytes, 4567);
  assert.equal(calls, 2);
  assert.equal((await listDatabases(true)).at(-1).isSystem, true);
  assert.equal(closed, 2);
});
