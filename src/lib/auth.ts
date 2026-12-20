import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { NextRequest } from "next/server";
import type { UserItem, UserPublicInfo } from "@/types";
import { getUsers, listVersion, saveUsers } from "@/lib/storage";
import { sessionCookie, verifySessionToken } from "@/lib/session";
import { check } from "@/lib/errors";

const derive = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64) as Buffer;
  return { salt, passwordHash: key.toString("hex") };
}

export async function verifyPassword(password: string, user: UserItem) {
  const key = await derive(password, user.salt, 64) as Buffer;
  const stored = Buffer.from(user.passwordHash, "hex");
  return stored.length === key.length && timingSafeEqual(key, stored);
}

export function sanitizeUser({ id, username, role, active, createdAt, lastLogin }: UserItem): UserPublicInfo {
  return { id, username, role, active, createdAt, lastLogin };
}

export async function ensureInitialAdmin() {
  if (getUsers().some(user => user.role === "admin")) return;
  const credentials = await hashPassword(process.env.INITIAL_ADMIN_PASSWORD || "admin123");
  const users = getUsers();
  if (users.some(user => user.role === "admin")) return;
  check(!users.some(user => user.username.toLowerCase() === "admin"), "Administrator account conflict", 500);
  users.unshift({
    id: "u_" + randomUUID(), username: "admin", ...credentials, role: "admin",
    active: true, createdAt: new Date().toISOString(), lastLogin: null,
  });
  saveUsers(users);
}

// A read-only snapshot for authentication. Mutations always load a fresh list.
let snapshot: { version: string; users: Map<string, UserItem> } | undefined;

function sessionUser(id: string) {
  const version = listVersion("users");
  if (!version) return undefined;
  if (snapshot?.version !== version) {
    snapshot = { version, users: new Map(getUsers().map(user => [user.id, user])) };
  }
  return snapshot.users.get(id);
}

export function verifyAuthenticatedUser(req: NextRequest, adminOnly = false, users?: UserItem[]) {
  const payload = verifySessionToken(req.cookies.get(sessionCookie)?.value);
  check(payload, "Please log in first", 401);
  const user = users ? users.find(item => item.id === payload.userId) : sessionUser(payload.userId);
  check(user?.active === true && user.username === payload.username && user.role === payload.role
    && user.sessionVersion === payload.version, "Session expired or account unavailable", 401);
  check(!adminOnly || user.role === "admin", "Admin privileges required", 403);
  return user;
}
