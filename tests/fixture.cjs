const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { NextRequest } = require("next/server");
const { createJiti } = require("jiti");

const project = path.resolve(__dirname, "..");
const baseline = process.argv.includes("--baseline");
const parent = baseline ? path.join(project, "tmp") : os.tmpdir();
fs.mkdirSync(parent, { recursive: true });
const root = fs.mkdtempSync(path.join(parent, "autobackup-test-"));
process.chdir(root);
process.on("exit", () => {
  process.chdir(project);
  if (path.dirname(root) === parent && path.basename(root).startsWith("autobackup-test-")) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
// Compare the original handler under exactly the same dependency tree without switching branches.
if (baseline) {
  const { execFileSync } = require("node:child_process");
  for (const file of ["src/lib/auth.ts", "src/lib/storage.ts", "src/app/api/history/route.ts"]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, execFileSync("git", ["show", "52f8f6b:" + file], { cwd: project }));
  }
}
const load = createJiti(__filename, {
  alias: { "@": path.join(baseline ? root : project, "src") }, fsCache: false,
  nativeModules: ["archiver"],
});
Object.assign(process.env, {
  SESSION_SECRET: "only-for-isolated-autobackup-tests", INITIAL_ADMIN_PASSWORD: "fixture-password",
  DEFAULT_BACKUP_DIR: "./backups", ALLOWED_BACKUP_ROOTS: "./backups", ALLOWED_SOURCE_ROOTS: "./inputs",
  MYSQLDUMP_PATH: path.resolve("absent.exe"), DB_PASSWORD: "", BACKUP_TIMEZONE: "UTC",
});
fs.mkdirSync("data");
fs.mkdirSync("inputs");
const route = name => load("@/app/api/" + name + "/route.ts");
const admin = {
  id: "fixture", username: "admin", role: "admin", active: true, createdAt: new Date(0).toISOString(),
  passwordHash: "0".repeat(128), salt: "a".repeat(32),
};
fs.writeFileSync("data/users.json", JSON.stringify([admin]));
const token = load(baseline ? "@/lib/auth.ts" : "@/lib/session.ts").createSessionToken(admin);
function request(url, method = "GET", body, cookie = token, headers = {}) {
  return new NextRequest("http://localhost/api/" + url, {
    method, headers: { cookie: "autobackup_session=" + cookie, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
module.exports = { load, root, route, admin, request, token };
