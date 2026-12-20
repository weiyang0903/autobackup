"use client";

import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { StatusAlert } from "@/components/StatusAlert";
import { DatabaseSelector } from "@/components/DatabaseSelector";
import { ManualBackupCard } from "@/components/ManualBackupCard";
import { ScheduleManager } from "@/components/ScheduleManager";
import { BackupHistoryTable } from "@/components/BackupHistoryTable";
import { message, request, useList } from "@/components/client";
import type { DatabaseInfo, SystemStatus, UserPublicInfo } from "@/types";

export default function HomePage() {
  const [user, setUser] = useState<UserPublicInfo>();
  const [error, setError] = useState("");
  const authenticate = useCallback(async () => {
    try {
      const data = await request<{ user: UserPublicInfo }>("auth/me");
      setUser(data.user);
      setError("");
    } catch (err) {
      setUser(undefined);
      setError(message(err));
    }
  }, []);

  useEffect(() => {
    authenticate();
    const check = () => { if (!document.hidden) authenticate(); };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [authenticate]);

  if (user) return <Dashboard key={user.id} user={user} authenticate={authenticate} />;
  return (
    <main className="min-h-screen flex items-center justify-center text-sm text-slate-600 gap-3">
      {error || "Checking authentication..."}
      {error && <button className="action" onClick={authenticate}>Retry</button>}
    </main>
  );
}

function Dashboard({ user, authenticate }: { user: UserPublicInfo; authenticate: () => void }) {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [databases, setDatabases] = useState<DatabaseInfo[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const history = useList("history");
  const schedules = useList("schedules");

  const load = useCallback(async () => {
    setLoading(true);
    const [system, result] = await Promise.allSettled([
      request<SystemStatus>("system/status"), request<{ databases: DatabaseInfo[] }>("databases"),
    ]);
    const next = system.status === "fulfilled" ? system.value : null;
    const list = result.status === "fulfilled" ? result.value.databases : [];
    const available = new Set(list.map(db => db.name));
    setStatus(next);
    setDatabases(list);
    if (result.status === "fulfilled") setSelected(previous => previous.filter(name => available.has(name)));
    setError(system.status === "rejected" ? message(system.reason) :
      result.status === "rejected" && next?.mysqlConnected ? message(result.reason) : "");
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  function refreshAll() {
    authenticate();
    load();
    history.refresh();
    schedules.refresh();
  }

  const defaultBackupDir = status?.defaultBackupDir || "./backups";
  return (
    <div className="min-h-screen pb-16">
      <Header status={status} loading={loading} onRefresh={refreshAll} currentUser={user} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {error && <StatusAlert type="error" message={error} />}
        {status && !status.mysqlConnected && (
          <StatusAlert type="error" title="MySQL Connection Error" message={status.errorMessage || "MySQL offline"} />
        )}
        {status?.mysqlConnected && !status.mysqldumpAvailable && (
          <StatusAlert type="warning" title="mysqldump Tool Missing" message={status.mysqldumpPath} />
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <DatabaseSelector databases={databases} selected={selected} onChange={setSelected} loading={loading} />
          <ManualBackupCard selectedDatabases={selected} defaultBackupDir={defaultBackupDir}
            disabled={loading || !status?.mysqlConnected || !status.mysqldumpAvailable || !databases.length}
            onComplete={history.refresh} />
        </div>
        {schedules.error && <StatusAlert type="error" title="Schedules" message={schedules.error} />}
        <ScheduleManager schedules={schedules.items} onRefresh={schedules.refresh}
          availableDatabases={databases.map(db => db.name)} defaultBackupDir={defaultBackupDir} />
        {history.error && <StatusAlert type="error" title="Backup history" message={history.error} />}
        <BackupHistoryTable history={history.items} onRefresh={history.refresh} currentUserRole={user.role} />
      </main>
      <footer className="mt-12 py-6 border-t border-slate-200 text-center text-xs text-slate-500">
        XAMPP MySQL AutoBackup Manager
      </footer>
    </div>
  );
}
