import { Icon } from "./Icon";

interface Props {
  value: number | null;
  onChange: (port: number | null) => void;
}

const clamp = (port: number) => Math.min(65535, Math.max(1, port));

/** Port override field. Empty means the project picks its own. */
export function PortStepper({ value, onChange }: Props) {
  const step = (delta: number) => onChange(clamp((value ?? 3000) + delta));
  return (
    <label className="stepper">
      <span>Port</span>
      <button type="button" onClick={() => step(-1)} aria-label="Lower port">
        <Icon name="minus" size={12} />
      </button>
      <input
        type="number"
        min={1}
        max={65535}
        placeholder="auto"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value ? clamp(Number(e.target.value)) : null)}
      />
      <button type="button" onClick={() => step(1)} aria-label="Raise port">
        <Icon name="plus" size={12} />
      </button>
    </label>
  );
}
