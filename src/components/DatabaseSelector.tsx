import { useState } from "react";
import { Database, Search, CheckSquare, Square, HardDrive } from "lucide-react";
import { formatBytes } from "./client";
import type { DatabaseInfo } from "@/types";

interface Props {
  databases: DatabaseInfo[];
  selected: string[];
  onChange: (selected: string[]) => void;
  loading: boolean;
}

export function DatabaseSelector({ databases, selected, onChange, loading }: Props) {
  const [search, setSearch] = useState("");
  const term = search.toLowerCase();
  const visible = databases.filter(db => db.name.toLowerCase().includes(term));
  const chosen = new Set(selected);
  const all = visible.length > 0 && visible.every(db => chosen.has(db.name));

  function toggle(names: string[], remove: boolean) {
    const next = new Set(chosen);
    for (const name of names) {
      if (remove) next.delete(name);
      else next.add(name);
    }
    onChange([...next]);
  }

  return (
    <section className="panel lg:col-span-2">
      <div className="toolbar mb-4">
        <h2 className="section-title"><Database size={16} />Select Databases to Export</h2>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input className="field pl-8" aria-label="Search databases" placeholder="Search databases..."
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button className="action shrink-0" onClick={() => toggle(visible.map(db => db.name), all)}
            disabled={loading || !visible.length}>{all ? "Deselect All" : "Select All"}</button>
        </div>
      </div>
      {loading || !visible.length ? (
        <p className="empty">{loading ? "Loading databases from MySQL..." : "No matching databases."}</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
          {visible.map(db => {
            const active = chosen.has(db.name);
            return (
              <button key={db.name} aria-pressed={active} onClick={() => toggle([db.name], active)}
                className={`flex items-center gap-2.5 p-3 rounded-lg border text-left ${active
                  ? "bg-blue-50 border-blue-300 ring-1 ring-blue-300"
                  : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}>
                {active ? <CheckSquare size={16} className="text-blue-600" /> : <Square size={16} className="text-slate-300" />}
                <span className="truncate">
                  <strong className="block truncate">{db.name}</strong>
                  <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    {db.tableCount ?? 0} tables · <HardDrive size={12} /> {formatBytes(db.sizeBytes)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-4 pt-3 border-t border-slate-100 text-slate-500">
        Selected: <strong className="text-blue-600">{selected.length}</strong> / {databases.length} databases
      </p>
    </section>
  );
}
