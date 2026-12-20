import { randomUUID } from "node:crypto";
import { authenticated, readBody } from "@/lib/api";
import { hashPassword, sanitizeUser, verifyAuthenticatedUser } from "@/lib/auth";
import { check } from "@/lib/errors";
import { getUsers, saveUsers } from "@/lib/storage";
import type { UserItem } from "@/types";

export const GET = authenticated(() => ({ success: true, users: getUsers().map(sanitizeUser) }), true);

function findUser(users: UserItem[], id: unknown) {
  check(typeof id === "string" && id, "User ID is required");
  const user = users.find(item => item.id === id);
  check(user, "User not found", 404);
  return user;
}

function credentials(password: unknown) {
  check(typeof password === "string" && password.length >= 6, "Password must be at least 6 characters long");
  return hashPassword(password);
}

export const POST = authenticated(async req => {
  const { username, password, role = "operator" } = await readBody(req);
  check(typeof username === "string" && /^[\w-]{3,}$/.test(username.trim()),
    "Username must be at least 3 letters, digits, underscores or dashes");
  check(role === "admin" || role === "operator", "Invalid role");
  const keys = await credentials(password);
  const users = getUsers();
  verifyAuthenticatedUser(req, true, users);
  const name = username.trim();
  check(!users.some(user => user.username.toLowerCase() === name.toLowerCase()), "Username already taken", 409);
  const user: UserItem = {
    id: "u_" + randomUUID(), username: name, ...keys, role, active: true,
    createdAt: new Date().toISOString(), lastLogin: null,
  };
  saveUsers([...users, user]);
  return { success: true, user: sanitizeUser(user) };
}, true);

export const PUT = authenticated(async req => {
  const { id, active, role, newPassword } = await readBody(req);
  check(active === undefined || typeof active === "boolean", "Invalid account state");
  check(role === undefined || role === "admin" || role === "operator", "Invalid role");
  const keys = newPassword === undefined ? undefined : await credentials(newPassword);
  const users = getUsers();
  verifyAuthenticatedUser(req, true, users);
  const target = findUser(users, id);
  check(target.username !== "admin" || (active !== false && role !== "operator"),
    "Cannot disable or demote the default administrator");
  if (keys || active === false || (role && role !== target.role)) target.sessionVersion = randomUUID();
  Object.assign(target, keys, { active: active ?? target.active, role: role ?? target.role });
  saveUsers(users);
  return { success: true, user: sanitizeUser(target) };
}, true);

export const DELETE = authenticated((req, admin) => {
  const users = getUsers();
  const target = findUser(users, req.nextUrl.searchParams.get("id"));
  check(target.id !== admin.id && target.username !== "admin", "Cannot delete your own or the default admin account");
  saveUsers(users.filter(user => user.id !== target.id));
  return { success: true, message: `User '${target.username}' deleted successfully` };
}, true);
