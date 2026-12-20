import { NextRequest, NextResponse } from "next/server";
import { sessionCookie, setSession, verifySessionToken } from "@/lib/session";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/auth/login" || pathname.startsWith("/_next/")) {
    return NextResponse.next();
  }
  const token = req.cookies.get(sessionCookie)?.value;
  const payload = verifySessionToken(token);
  if (!payload) {
    const login = new URL("/login", req.url);
    login.searchParams.set("from", pathname);
    const response = pathname.startsWith("/api/")
      ? NextResponse.json({ success: false, error: "Please log in first" }, { status: 401 })
      : NextResponse.redirect(login);
    return token ? setSession(response) : response;
  }
  if (pathname.startsWith("/api/users") && payload.role !== "admin") {
    return NextResponse.json({ success: false, error: "Admin privilege required" }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
