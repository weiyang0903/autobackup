const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { load, request, route, token } = require("./fixture.cjs");
const users = route("users");
const cookie = res => res.cookies.get("autobackup_session")?.value;
const login = (username, password) => route("auth/login").POST(request("auth/login", "POST", { username, password }));
const me = key => route("auth/me").GET(request("auth/me", "GET", undefined, key));
const edit = body => users.PUT(request("users", "PUT", body));

test("admin checks, root protection and non-string credentials", async () => {
  assert.equal((await login(77, "invalid")).status, 400);
  assert.equal((await login("admin", {})).status, 400);
  assert.equal((await me(token + ".extra")).status, 401);
  for (const patch of [{ role: "operator" }, { active: false }, { role: "owner" }, { newPassword: "" }]) {
    assert.equal((await edit({ id: "fixture", ...patch })).status, 400);
  }
  assert.equal((await users.DELETE(request("users?id=fixture", "DELETE"))).status, 400);
});

test("concurrent creation, operator permissions and session revocation", async () => {
  const create = () => users.POST(request("users", "POST", { username: "staff", password: "secret1" }));
  const responses = await Promise.all([create(), create()]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  const { user } = await responses.find(r => r.ok).json();
  assert.equal(user.passwordHash, undefined);
  const key = cookie(await login("STAFF", "secret1"));
  assert.ok(key);
  assert.equal((await me(key)).status, 200);
  assert.equal((await users.GET(request("users", "GET", undefined, key))).status, 403);
  assert.equal((await route("history").DELETE(request("history?id=42", "DELETE", undefined, key))).status, 403);

  const change = route("auth/change-password");
  const updated = await change.POST(request("auth/change-password", "POST", { oldPassword: "secret1", newPassword: "secret2" }, key));
  assert.equal(updated.status, 200);
  assert.equal((await me(key)).status, 401);
  assert.equal((await me(cookie(updated))).status, 200);
  assert.equal((await edit({ id: user.id, newPassword: "secret3" })).status, 200);
  assert.equal((await me(cookie(updated))).status, 401);
  const fresh = cookie(await login("staff", "secret3"));
  assert.ok(fresh);
  await edit({ id: user.id, active: false });
  assert.equal((await login("staff", "secret3")).status, 403);
  await edit({ id: user.id, active: true });
  assert.equal((await me(fresh)).status, 401);
  assert.equal((await users.DELETE(request("users?id=" + user.id, "DELETE"))).status, 200);
});

test("first login initializes the administrator and a local key only once", async () => {
  delete process.env.SESSION_SECRET;
  fs.writeFileSync("data/users.json", "[]");
  const first = await login("admin", "fixture-password");
  const second = await login("admin", "fixture-password");
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal((await me(cookie(first))).status, 200);
  assert.equal(load("@/lib/storage.ts").getUsers().length, 1);
  assert.equal(fs.statSync("data/.session-secret").size, 64);
  assert.equal((await me(token)).status, 401);
  assert.equal(cookie(await route("auth/logout").POST()), "");
});
