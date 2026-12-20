import { NextResponse } from "next/server";
import { api, readBody } from "@/lib/api";
import { ensureInitialAdmin, sanitizeUser, verifyPassword } from "@/lib/auth";
import { check } from "@/lib/errors";
import { setSession } from "@/lib/session";
import { getUsers, saveUsers } from "@/lib/storage";

export const POST = api(async req => {
  const { username, password } = await readBody(req);
  check(typeof username === "string" && username.trim() && typeof password === "string" && password,
    "Username and password are required");
  await ensureInitialAdmin();
  const name = username.trim().toLowerCase();
  const user = getUsers().find(item => item.username.toLowerCase() === name);
  const invalid = "Invalid username or password";
  check(user, invalid, 401);
  check(user.active, "This account is disabled. Please contact an administrator.", 403);
  check(await verifyPassword(password, user), invalid, 401);

  // Password verification yields to concurrent account edits.
  const users = getUsers();
  const current = users.find(item => item.id === user.id);
  check(current?.active && current.passwordHash === user.passwordHash, invalid, 401);
  current.lastLogin = new Date().toISOString();
  saveUsers(users);
  return setSession(NextResponse.json({ success: true, user: sanitizeUser(current) }), current);
});
