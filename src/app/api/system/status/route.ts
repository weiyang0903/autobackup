import { authenticated } from "@/lib/api";
import { checkSystemStatus } from "@/lib/db";
import { initScheduler } from "@/lib/scheduler";

export const GET = authenticated(() => {
  initScheduler();
  return checkSystemStatus();
});
