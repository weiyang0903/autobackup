import { useState } from "react";
import { Archive, Check, CheckCircle2, Clock, Copy, Folder, History, Sparkles, Trash2, XCircle } from "lucide-react";
import { formatBytes, message, request } from "./client";
import type { BackupHistoryItem, UserRole } from "@/types";

interface Props {
  history: BackupHistoryItem[] | null;
  onRefresh: () => void;
  currentUserRole: UserRole;
}

const pageSize = 50;

export function BackupHistoryTable({ history, onRefresh, currentUserRole }: Props) {
  const [copied, setCopied] = useState("");
  const [removing, setRemoving] = useState("");
  const [page, setPage] = useState(1);
  const pages = Math.ceil((history?.length || 0) / pageSize);
  const current = Math.min(pages, page);
  const start = (current - 1) * pageSize;

  async function copyPath(item: BackupHistoryItem) {
    try {
      await navigator.clipboard.writeText(item.filePath);
      setCopied(item.id);
      setTimeout(() => setCopied(id => id === item.id ? "" : id), 2000);
    } catch {
      window.prompt("Copy the backup path", item.filePath);
    }
  }

  async function remove(item: BackupHistoryItem) {
    if (!confirm(`Delete '${item.fileName}' from history and remove its files from disk?`)) return;
    setRemoving(item.id);
    try {
      await request(`history?id=${encodeURIComponent(item.id)}&deleteFile=true`, "DELETE");
      onRefresh();
    } catch (err) {
      alert(message(err));
    } finally {
      setRemoving("");
    }
  }

  return (
    <section className="panel">
      <div className="toolbar mb-4">
        <h2 className="section-title"><History size={16} />Backup History &amp; Files</h2>
        {pages > 1 && (
          <div className="flex items-center gap-2 text-slate-600">
            <button className="action" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</button>
            {current} / {pages}
            <button className="action" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        )}
      </div>
      {!history?.length ? (
        <p className="empty">{history ? "No backup history records yet." : "Loading history records..."}</p>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="data-table">
            <thead>
              <tr>
                {["Status", "Trigger", "Targets (DBs & Folders)", "Relative Path", "Total Size", "Duration", "Timestamp", "Actions"]
                  .map(label => <th key={label}>{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {history.slice(start, start + pageSize).map(item => {
                const manual = item.triggerType === "manual";
                const success = item.status === "SUCCESS";
                return (
                  <tr key={item.id}>
                    <td>
                      {success ? (
                        <span className="flex items-center gap-1 text-emerald-700"><CheckCircle2 size={14} />Success</span>
                      ) : (
                        <span className="flex items-center gap-1 text-red-700" title={item.errorMessage || item.status}>
                          <XCircle size={14} />{item.status === "FAILED" ? "Failed" : item.status}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="flex items-center gap-1">
                        {manual ? <Sparkles size={13} className="text-emerald-600" /> : <Clock size={13} className="text-purple-600" />}
                        {manual ? "Manual" : item.scheduleName || "Schedule"}
                      </span>
                      {item.triggeredBy && <span className="text-slate-500">by {item.triggeredBy}</span>}
                    </td>
                    <td>
                      <div className="truncate max-w-xs font-medium" title={item.databases.join(", ")}>{item.databases.join(", ")}</div>
                      {!!item.sourceFolders?.length && (
                        <div className="flex items-center gap-1 text-slate-500" title={item.sourceFolders.join(", ")}>
                          <Folder size={12} />{item.sourceFolders.map(folder => folder.split(/[\\/]/).pop()).join(", ")}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5 max-w-xs">
                        <span className="truncate font-mono text-slate-700" title={item.filePath}>{item.fileName}</span>
                        {item.filePath && (
                          <button onClick={() => copyPath(item)} className="p-1 text-slate-500" title="Copy full physical path">
                            {copied === item.id ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                        )}
                      </div>
                    </td>
                    <td>{formatBytes(item.fileSize)}</td>
                    <td>{item.durationMs}ms</td>
                    <td>{new Date(item.timestamp).toLocaleString()}</td>
                    <td>
                      <div className="flex gap-2">
                        {success && (
                          <a href={`/api/backup/download?id=${encodeURIComponent(item.id)}`} className="action text-blue-700">
                            <Archive size={13} />Download ZIP
                          </a>
                        )}
                        {currentUserRole === "admin" && (
                          <button className="action danger" onClick={() => remove(item)} disabled={!!removing} title="Delete record and files">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
