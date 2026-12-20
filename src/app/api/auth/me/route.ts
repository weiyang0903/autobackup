import { authenticated } from "@/lib/api";
import { sanitizeUser } from "@/lib/auth";

export const GET = authenticated((_, user) => ({ success: true, user: sanitizeUser(user) }));
