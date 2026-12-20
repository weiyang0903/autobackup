import { useEffect, useState } from "react";
import { Folder, ArrowUp, HardDrive, Check, ChevronRight, RefreshCw } from "lucide-react";
import { Modal } from "./Modal";
import { message, request } from "./client";

interface Props {
  onClose: () => void;
  onSelect: (path: string) => void;
  initialPath: string;
}

interface Listing {
  currentPath: string;
  parentPath: string | null;
  drives: string[];
  restricted: boolean;
  directories: { name: string; path: string }[];
}

export function DirectoryPickerModal({ onClose, onSelect, initialPath }: Props) {
  const [target, setTarget] = useState({ path: initialPath });
  const [listing, setListing] = useState<Listing>();
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSelected("");
    setSearch("");
    setError("");
    request<Listing>("system/browse-directories?path=" + encodeURIComponent(target.path))
      .then(data => {
        if (!active) return;
        setListing(data);
        setSelected(data.currentPath);
      })
      .catch(err => { if (active) setError(message(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [target]);

  const open = (path = "") => setTarget({ path });
  const term = search.toLowerCase();
  const folders = listing?.directories.filter(dir => dir.name.toLowerCase().includes(term));
  return (
    <Modal title="Browse & Select Source Folder" onClose={onClose} width="max-w-2xl">
      <div className="flex items-center flex-wrap gap-2">
        <HardDrive size={14} />{listing?.restricted ? "Roots" : "Drives"}
        {listing?.drives.map(path => (
          <button key={path} className="action font-mono" onClick={() => open(path)}>{path}</button>
        ))}
        <button className="action ml-auto" onClick={() => open()}>{listing?.restricted ? "Default Root" : "Project Root"}</button>
      </div>
      <div className="flex items-center gap-2">
        <button className="action" disabled={!listing?.parentPath || loading} title="Go to parent directory"
          onClick={() => open(listing?.parentPath || "")}><ArrowUp size={15} /></button>
        <span className="flex-1 font-mono break-all">{listing?.currentPath || target.path}</span>
        <button className="action" onClick={() => open(target.path)} disabled={loading} title="Refresh current folder">
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>
      </div>
      <input className="field" placeholder="Filter subfolders..." aria-label="Filter subfolders"
        value={search} onChange={e => setSearch(e.target.value)} />
      <div className="h-60 overflow-y-auto rounded-lg border border-slate-200 p-2">
        {error ? <p className="text-red-700" role="alert">{error}</p>
          : loading ? <p className="empty">Scanning folders...</p>
          : !folders?.length ? <p className="empty">{term ? "No matching subfolders" : "No subfolders"}</p>
          : folders.map(dir => (
            <div key={dir.path} className={`flex gap-1 rounded-lg ${selected === dir.path
              ? "bg-purple-50 text-purple-900" : "hover:bg-slate-50"}`}>
              <button className="flex flex-1 items-center min-w-0 gap-2 px-3 py-2 text-left"
                onClick={() => setSelected(dir.path)} onDoubleClick={() => open(dir.path)} aria-pressed={selected === dir.path}>
                <Folder size={14} className="text-amber-500 shrink-0" /><span className="truncate">{dir.name}</span>
              </button>
              <button className="flex items-center text-blue-700 px-2" onClick={() => open(dir.path)}>
                Open <ChevronRight size={13} />
              </button>
            </div>
          ))}
      </div>
      <p className="break-all">Selected Path: <span className="font-mono">{selected || "None"}</span></p>
      <div className="flex justify-end gap-2">
        <button className="action" onClick={onClose}>Cancel</button>
        <button className="action purple" disabled={!selected || loading || !!error}
          onClick={() => { onSelect(selected); onClose(); }}>
          <Check size={14} />Select This Folder
        </button>
      </div>
    </Modal>
  );
}
