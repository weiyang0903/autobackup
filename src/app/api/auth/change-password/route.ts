import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authenticated, readBody } from "@/lib/api";
import { hashPassword, verifyAuthenticatedUser, verifyPassword } from "@/lib/auth";
import { check } from "@/lib/errors";
import { setSession } from "@/lib/session";
import { getUsers, saveUsers } from "@/lib/storage";

export const POST = authenticated(async (req, user) => {
  const { oldPassword, newPassword } = await readBody(req);
  check(typeof oldPassword === "string" && oldPassword, "Current password is required");
  check(typeof newPassword === "string" && newPassword.length >= 6, "New password must be at least 6 characters long");
  check(await verifyPassword(oldPassword, user), "Incorrect old password");
  const credentials = await hashPassword(newPassword);
  const users = getUsers();
  const current = verifyAuthenticatedUser(req, false, users);
  Object.assign(current, credentials, { sessionVersion: randomUUID() });
  saveUsers(users);
  return setSession(NextResponse.json({ success: true, message: "Password changed successfully" }), current);
});
