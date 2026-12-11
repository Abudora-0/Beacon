import { useEffect, useRef, useState, type ReactNode } from "react";

export interface Command {
  label: string;
  hint?: string;
  run: () => void;
}

/** A modal on the native dialog element, which handles focus and Escape. */
function Modal({ className, onClose, children }: { className: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </dialog>
  );
}

interface ConfirmProps {
  title: string;
  message: string;
  action: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({ title, message, action, onConfirm, onClose }: ConfirmProps) {
  return (
    <Modal className="confirm" onClose={onClose}>
      <div className="dialog-body">
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            autoFocus
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {action}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = commands.filter((c) =>
    words.every((w) => `${c.label} ${c.hint ?? ""}`.toLowerCase().includes(w))
  );

  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);

  function run(command: Command) {
    onClose();
    command.run();
  }

  return (
    <Modal className="palette" onClose={onClose}>
      <input
        autoFocus
        placeholder="Search projects and commands"
        aria-label="Search projects and commands"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setIndex((i) => (i + step + matches.length) % matches.length || 0);
          } else if (e.key === "Enter" && matches[index]) {
            run(matches[index]);
          }
        }}
      />
      <div className="palette-list" ref={list}>
        {matches.map((c, i) => (
          <button
            key={`${c.label} ${c.hint ?? ""}`}
            className={i === index ? "active" : ""}
            onClick={() => run(c)}
            onMouseMove={() => setIndex(i)}
          >
            <span>{c.label}</span>
            {c.hint && <small>{c.hint}</small>}
          </button>
        ))}
        {matches.length === 0 && <p className="empty">Nothing found.</p>}
      </div>
    </Modal>
  );
}
