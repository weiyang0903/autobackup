import { useCallback, useEffect, useRef, useState } from "react";
import type { BackupHistoryItem, ScheduleItem } from "@/types";

export function formatBytes(bytes = 0) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.max(0, Math.min(Math.floor(Math.log2(bytes) / 10), units.length - 1));
  return Number((bytes / 1024 ** i).toFixed(2)) + " " + units[i];
}

export const message = (error: unknown) => error instanceof Error ? error.message : String(error);

async function responseData(response: Response) {
  if (response.status === 401 && location.pathname !== "/login") location.replace("/login");
  const data = await response.json();
  if (!response.ok || data.success === false) throw new Error(data.error || "Request failed");
  return data;
}

export async function request<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch("/api/" + url, {
    method, headers: body ? { "Content-Type": "application/json" } : {}, body: JSON.stringify(body),
  });
  return responseData(response);
}

type Lists = { history: BackupHistoryItem[]; schedules: ScheduleItem[] };

export function useList<K extends keyof Lists>(name: K) {
  const [items, setItems] = useState<Lists[K] | null>(null);
  const [error, setError] = useState("");
  const tag = useRef<string | null>(null);
  const pending = useRef<AbortController | null>(null);

  const refresh = useCallback(async (silent = false) => {
    if (silent && (document.hidden || pending.current)) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const response = await fetch("/api/" + name, {
        signal: controller.signal, cache: "no-store",
        headers: tag.current ? { "If-None-Match": tag.current } : {},
      });
      if (response.status !== 304) {
        const data: Lists = await responseData(response);
        if (controller.signal.aborted) return;
        tag.current = response.headers.get("etag");
        setItems(data[name]);
      }
      setError("");
    } catch (error) {
      if (!controller.signal.aborted) setError(message(error));
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [name]);

  useEffect(() => {
    refresh();
    const poll = () => refresh(true);
    const timer = setInterval(poll, 5000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
      pending.current?.abort();
    };
  }, [refresh]);
  return { items, refresh, error };
}
