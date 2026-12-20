import { useState, type FormEvent } from "react";
import { Clock, Folder, FolderOpen, FolderPlus, Pencil, Plus, Power, Trash2, X } from "lucide-react";
import type { ScheduleItem, ScheduleFrequencyType } from "@/types";
import { DirectoryPickerModal } from "./DirectoryPickerModal";
import { StatusAlert } from "./StatusAlert";
import { message, request } from "./client";

interface Props {
  schedules: ScheduleItem[] | null;
  availableDatabases: string[];
  defaultBackupDir: string;
  onRefresh: () => void;
}

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const frequencies = [
  ["hourly", "Every Hour", "At minute :00"],
  ["daily", "Daily", "Specific time(s)"],
  ["weekly", "Weekly", "Chosen days & times"],
] as const;

function describe(item: ScheduleItem) {
  const times = item.times?.join(", ") || item.cronExpressions?.join(", ") || item.cronExpression;
  switch (item.frequencyType) {
    case "hourly": return "Every Hour (at :00)";
    case "daily": return "Daily at " + times;
    case "weekly": return `Weekly on ${item.weekDays?.map(d => days[d]).join(", ")} at ${times}`;
    default: return times || "Custom";
  }
}

function toggle<T>(list: T[], value: T) {
  return list.includes(value) ? list.filter(item => item !== value) : [...list, value];
}

export function ScheduleManager({ schedules, availableDatabases, defaultBackupDir, onRefresh }: Props) {
  const [editing, setEditing] = useState<ScheduleItem | "new" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = editing === "new" ? null : editing;

  async function change(item: ScheduleItem, remove = false) {
    if (remove && !confirm(`Delete the schedule '${item.name}'?`)) return;
    setError("");
    setBusy(true);
    try {
      if (remove) {
        await request("schedules?id=" + encodeURIComponent(item.id), "DELETE");
        if (item.id === current?.id) setEditing(null);
      } else {
        await request("schedules", "PUT", { id: item.id, enabled: !item.enabled });
      }
      onRefresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel space-y-4">
      <div className="toolbar">
        <h2 className="section-title"><Clock size={16} />Automated Schedules (Databases &amp; Folders)</h2>
        {!editing && (
          <button className="action purple" onClick={() => setEditing("new")}><Plus size={14} />New Schedule</button>
        )}
      </div>
      {error && <StatusAlert type="error" message={error} />}
      {editing && (
        <ScheduleForm key={current?.id || "new"} item={current} availableDatabases={availableDatabases}
          defaultBackupDir={defaultBackupDir} onRefresh={onRefresh} onClose={() => setEditing(null)} />
      )}
      {!schedules?.length ? (
        <p className="empty">{schedules ? "No automated schedules configured yet." : "Loading schedules..."}</p>
      ) : schedules.map(item => {
        const active = current?.id === item.id;
        return (
          <div key={item.id} className={`toolbar p-3.5 rounded-lg border ${active
            ? "bg-purple-50 border-purple-300 ring-1 ring-purple-300" : "bg-slate-50 border-slate-200"}`}>
            <div className="min-w-0 space-y-1.5 break-words">
              <div className="flex items-center gap-2">
                <strong className="text-sm break-all">{item.name}</strong>
                <span className={item.enabled ? "text-emerald-700" : "text-slate-500"}>
                  {item.enabled ? "Active" : "Paused"}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                <span className="flex items-center gap-1"><Clock size={13} />{describe(item)}</span>
                {!!item.databases?.length && <span>DBs: {item.databases.join(", ")}</span>}
                {!!item.sourceFolders?.length && (
                  <span className="flex items-center gap-1" title={item.sourceFolders.join(", ")}>
                    <Folder size={13} />Folders: {item.sourceFolders.map(path => path.split(/[\\/]/).pop()).join(", ")}
                  </span>
                )}
                {item.lastRun && <span>Last run: {new Date(item.lastRun).toLocaleString()}</span>}
              </div>
            </div>
            <div className="flex gap-2">
              <button className={active ? "action purple" : "action"} onClick={() => setEditing(item)} disabled={busy}>
                <Pencil size={13} />{active ? "Editing" : "Edit"}
              </button>
              <button className={`action ${item.enabled ? "text-amber-700" : "text-emerald-700"}`}
                onClick={() => change(item)} disabled={busy}>
                <Power size={13} />{item.enabled ? "Pause" : "Resume"}
              </button>
              <button className="action danger" onClick={() => change(item, true)} title="Delete Schedule" disabled={busy}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}

interface FormProps extends Omit<Props, "schedules"> {
  item: ScheduleItem | null;
  onClose: () => void;
}

function ScheduleForm({ item, availableDatabases, defaultBackupDir, onRefresh, onClose }: FormProps) {
  const [databases, setDatabases] = useState(item?.databases || []);
  const [folders, setFolders] = useState(item?.sourceFolders || []);
  const [folder, setFolder] = useState("");
  const [picker, setPicker] = useState(false);
  const [frequency, setFrequency] = useState<ScheduleFrequencyType>(item?.frequencyType || "hourly");
  const [weekDays, setWeekDays] = useState(item?.weekDays || []);
  const [times, setTimes] = useState(item?.times || []);
  const [time, setTime] = useState("09:00");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = new Set(databases);

  function addFolder(path: string) {
    if (!path) return setPicker(true);
    if (folders.includes(path)) return setError("Folder already added");
    setFolders([...folders, path]);
    setFolder("");
    setError("");
  }

  function addTime() {
    if (!time) return;
    if (times.includes(time)) return setError("Time already added");
    setTimes([...times, time].sort());
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!databases.length && !folders.length) return setError("Select a database or add a folder");
    if (frequency !== "hourly" && !times.length) return setError("Add at least one backup time");
    if (frequency === "weekly" && !weekDays.length) return setError("Select at least one weekday");
    setBusy(true);
    setError("");
    try {
      await request("schedules", item ? "PUT" : "POST", {
        id: item?.id, name: data.get("name"), databases, sourceFolders: folders,
        frequencyType: frequency, times: frequency !== "hourly" ? times : undefined,
        weekDays: frequency === "weekly" ? weekDays : undefined, backupDir: String(data.get("backupDir")).trim(),
      });
      onRefresh();
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={save} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="toolbar">
          <h3 className="font-semibold text-sm">{item ? "Edit Backup Schedule" : "Configure New Backup Schedule"}</h3>
          <button type="button" className="action" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        {error && <StatusAlert type="error" message={error} />}
        <label className="block font-medium">Schedule Name *
          <input name="name" className="field mt-1 bg-white" required defaultValue={item?.name} placeholder="Daily Project Backup" />
        </label>
        <fieldset>
          <legend className="font-medium mb-2">Databases to Include (Optional if folders are selected)</legend>
          <div className="flex flex-wrap gap-2">
            {[...new Set([...availableDatabases, ...databases])].map(db => (
              <button key={db} type="button" aria-pressed={selected.has(db)} className={selected.has(db) ? "action purple" : "action"}
                onClick={() => setDatabases(toggle(databases, db))}>{db}</button>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="source" className="font-medium block mb-1">Source Folders to Backup</label>
          <div className="flex gap-2">
            <input id="source" className="field bg-white" value={folder} placeholder="Enter a folder path or browse"
              onChange={e => setFolder(e.target.value)} onKeyDown={e => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addFolder(folder.trim());
                }
              }} />
            <button className="action" type="button" title="Browse local folders" onClick={() => setPicker(true)}>
              <FolderOpen size={15} />
            </button>
            <button type="button" className="action shrink-0" onClick={() => addFolder(folder.trim())}>
              <FolderPlus size={14} />{folder.trim() ? "Add Folder" : "Browse / Add Folder"}
            </button>
          </div>
          <Selections values={folders} remove={path => setFolders(toggle(folders, path))} />
        </div>
        <fieldset>
          <legend className="font-medium mb-2">Backup Frequency *</legend>
          <div className="grid grid-cols-3 gap-2">
            {frequencies.map(([value, label, hint]) => (
              <button type="button" key={value} aria-pressed={frequency === value} onClick={() => setFrequency(value)}
                className={`action flex-col py-2 ${frequency === value ? "purple" : ""}`}>
                {label}<span className="font-normal text-[11px]">{hint}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {frequency === "weekly" && (
          <fieldset>
            <legend className="font-medium mb-2">Select Days of Week *</legend>
            <div className="flex gap-2 flex-wrap">
              {[1, 2, 3, 4, 5, 6, 0].map(day => (
                <button type="button" key={day} className={weekDays.includes(day) ? "action purple" : "action"}
                  aria-pressed={weekDays.includes(day)} onClick={() => setWeekDays(toggle(weekDays, day))}>{days[day]}</button>
              ))}
            </div>
          </fieldset>
        )}
        {frequency !== "hourly" && (
          <div>
            <label htmlFor="time" className="block font-medium mb-1">Backup Times *</label>
            <div className="flex gap-2">
              <input id="time" type="time" className="field w-auto bg-white" value={time} onChange={e => setTime(e.target.value)} />
              <button type="button" className="action" onClick={addTime}><Plus size={14} />Add Time</button>
            </div>
            <Selections values={times} remove={value => setTimes(toggle(times, value))} />
          </div>
        )}
        <label className="block font-medium">Custom Target Directory (Optional)
          <input className="field mt-1 bg-white" name="backupDir" defaultValue={item?.backupDir} placeholder={"Default: " + defaultBackupDir} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="action" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="action purple" disabled={busy}>{busy ? "Saving..." : item ? "Update Schedule" : "Save Schedule"}</button>
        </div>
      </form>
      {picker && <DirectoryPickerModal onClose={() => setPicker(false)} initialPath={folder.trim()} onSelect={addFolder} />}
    </>
  );
}

function Selections({ values, remove }: { values: string[]; remove: (value: string) => void }) {
  if (!values.length) return null;
  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {values.map(value => (
        <button key={value} type="button" className="action break-all text-purple-800" title={"Remove " + value}
          onClick={() => remove(value)}>
          {value}<X size={13} className="shrink-0" />
        </button>
      ))}
    </div>
  );
}
