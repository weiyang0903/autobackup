import { NextRequest, NextResponse } from "next/server";
import { verifyAuthenticatedUser } from "@/lib/auth";
import { ApiError, check } from "@/lib/errors";
import { setSession } from "@/lib/session";
import { getHistory, getSchedules, listVersion } from "@/lib/storage";
import type { UserItem } from "@/types";

export type Body = Record<string, unknown>;

export async function readBody(req: NextRequest): Promise<Body> {
  const body = await req.json().catch(() => null);
  check(body && typeof body === "object" && !Array.isArray(body), "Expected a JSON object");
  return body;
}

export function api(handler: (req: NextRequest) => unknown) {
  return async (req: NextRequest) => {
    try {
      const result = await handler(req);
      return result instanceof Response ? result : NextResponse.json(result);
    } catch (error) {
      const known = error instanceof ApiError;
      if (!known) console.error("Request failed", error);
      const status = known ? error.status : 500;
      const response = NextResponse.json({
        success: false, error: known ? error.message : "Operation failed. Check the server log.",
      }, { status });
      return status === 401 ? setSession(response) : response;
    }
  };
}

export function authenticated(handler: (req: NextRequest, user: UserItem) => unknown, adminOnly = false) {
  return api(req => handler(req, verifyAuthenticatedUser(req, adminOnly)));
}

export function listEndpoint(name: "history" | "schedules") {
  return authenticated(req => {
    const version = listVersion(name);
    const headers = { "Cache-Control": "private, no-cache", Vary: "Cookie", ETag: version || "" };
    if (version && req.headers.get("if-none-match") === version) {
      return new NextResponse(null, { status: 304, headers });
    }
    const items = name === "history" ? getHistory() : getSchedules();
    headers.ETag = version || listVersion(name)!;
    return NextResponse.json({ success: true, [name]: items }, { headers });
  });
}
