import { useState } from "react";
import { Play, Folder, Sparkles, Loader2 } from "lucide-react";
import { formatBytes, message, request } from "./client";
import { StatusAlert } from "./StatusAlert";
import type { BackupHistoryItem } from "@/types";

interface Props {
  selectedDatabases: string[];
  defaultBackupDir: string;
  disabled: boolean;
  onComplete: () => void;
}

export function ManualBackupCard({ selectedDatabases, defaultBackupDir, disabled, onComplete }: Props) {
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ type: "success" | "error"; message: string }>();

  async function backup() {
    setBusy(true);
    setResult(undefined);
    try {
      const { item } = await request<{ item: BackupHistoryItem }>("backup/manual", "POST", {
        databases: selectedDatabases, customBackupDir: path.trim() || undefined,
      });
      setResult({ type: "success", message: `Exported ${item.fileName} (${formatBytes(item.fileSize)} in ${item.durationMs}ms)` });
    } catch (error) {
      setResult({ type: "error", message: message(error) });
    } finally {
      setBusy(false);
      onComplete();
    }
  }

  return (
    <section className="panel space-y-4">
      <h2 className="section-title"><Sparkles size={16} />Immediate Manual Export</h2>
      <div>
        <label htmlFor="output" className="flex items-center gap-1.5 font-medium mb-1.5">
          <Folder size={14} />Destination Backup Directory
        </label>
        <div className="flex gap-2">
          <input id="output" className="field" value={path} onChange={e => setPath(e.target.value)}
            placeholder={`Default: ${defaultBackupDir}`} />
          {path && <button className="action" onClick={() => setPath("")}>Reset</button>}
        </div>
        <p className="mt-1.5 text-slate-500">Use an absolute path or a path relative to this project.</p>
      </div>
      <button className="action primary w-full py-2.5" onClick={backup} disabled={disabled || busy || !selectedDatabases.length}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
        {busy ? "Running mysqldump..." : `Export Now (${selectedDatabases.length} Selected)`}
      </button>
      {result && <StatusAlert {...result} />}
    </section>
  );
}
