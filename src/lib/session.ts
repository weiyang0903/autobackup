import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import type { SessionPayload, UserItem } from "@/types";

export const sessionCookie = "autobackup_session";
const lifetime = 7 * 86400;
let localKey: string;

function secret() {
  if (process.env.SESSION_SECRET?.trim()) return process.env.SESSION_SECRET;
  if (localKey) return localKey;
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), "data");
  const file = path.join(/* turbopackIgnore: true */ dir, ".session-secret");
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(file, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const key = fs.readFileSync(file, "utf8");
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("Invalid local session key");
  return localKey = key;
}

const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

export function createSessionToken(user: UserItem) {
  const payload: SessionPayload = {
    userId: user.id, username: user.username, role: user.role, version: user.sessionVersion,
    exp: Math.floor(Date.now() / 1000) + lifetime,
  };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return data + "." + sign(data);
}

export function verifySessionToken(token?: string): SessionPayload | null {
  if (!token || !/^[\w-]+\.[\w-]{43}$/.test(token)) return null;
  const [data, signature] = token.split(".");
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(data)))) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    return typeof payload.userId === "string" && Number.isSafeInteger(payload.exp)
      && payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}

export function setSession(response: NextResponse, user?: UserItem) {
  response.cookies.set(sessionCookie, user ? createSessionToken(user) : "", {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: user ? lifetime : 0,
    secure: process.env.COOKIE_SECURE === "true",
  });
  return response;
}
