import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}

export function Modal({ title, onClose, children, width = "max-w-xl" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-label={title} onCancel={onClose}
      className={`panel m-auto w-[94%] max-h-[90vh] space-y-4 text-slate-800 ${width}`}>
      <div className="toolbar border-b border-slate-200 pb-3">
        <h2 className="section-title">{title}</h2>
        <button onClick={onClose} className="action p-1.5" aria-label="Close"><X size={16} /></button>
      </div>
      {children}
    </dialog>
  );
}
