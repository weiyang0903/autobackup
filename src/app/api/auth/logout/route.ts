import { NextResponse } from "next/server";
import { setSession } from "@/lib/session";

export async function POST() {
  return setSession(NextResponse.json({ success: true, message: "Logged out" }));
}
