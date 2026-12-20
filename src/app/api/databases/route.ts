import { authenticated } from "@/lib/api";
import { listDatabases } from "@/lib/db";

export const GET = authenticated(async req => ({
  success: true, databases: await listDatabases(req.nextUrl.searchParams.get("includeSystem") === "true"),
}));
