import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LogLine } from "../types";
import { Icon } from "./Icon";

const PROBLEM = /⚠|\berror\b|\bfailed\b|EADDRINUSE|-> [45]\d\d/i;

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour12: false });

interface Props {
  lines: LogLine[];
  placeholder: string;
  onClear: () => void;
}

export function LogPane({ lines, placeholder, onClear }: Props) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  // Follow the tail unless the user has scrolled up to read.
  const follow = useRef(true);

  const needle = query.trim().toLowerCase();
  const visible = needle ? lines.filter((l) => l.text.toLowerCase().includes(needle)) : lines;

  useLayoutEffect(() => {
    if (follow.current && body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [visible.length, lines]);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  function copy() {
    navigator.clipboard
      .writeText(visible.map((l) => l.text).join("\n"))
      .then(() => setCopied(true))
      .catch(() => {});
  }

  return (
    <div className="log-pane">
      <div className="log-toolbar">
        <input
          className="field"
          placeholder="Find in output"
          aria-label="Find in output"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="log-count">
          {needle ? `${visible.length} of ${lines.length}` : `${lines.length} lines`}
        </span>
        <button className="btn" onClick={copy} disabled={visible.length === 0}>
          <Icon name="copy" size={14} /> {copied ? "Copied" : "Copy"}
        </button>
        <button className="btn" onClick={onClear} disabled={lines.length === 0}>
          <Icon name="trash" size={14} /> Clear
        </button>
      </div>
      <div
        className="log-body"
        ref={body}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {visible.length === 0 ? (
          <div className="log-placeholder">{needle ? "No matching lines." : placeholder}</div>
        ) : (
          visible.map((l) => (
            <div className={`log-line ${PROBLEM.test(l.text) ? "problem" : ""}`} key={l.id}>
              <time>{time(l.at)}</time>
              <span>{l.text}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
