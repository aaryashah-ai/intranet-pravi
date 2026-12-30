import { useId } from "react";

export interface RoleOption {
  value: string;
  name: string;
  note: string;
}

/** One card for each role. The arrow keys move between them, like any other choice of one. */
export function RoleCards({ value, options, onChange }: { value: string; options: RoleOption[]; onChange: (value: string) => void }) {
  const name = useId();
  return (
    <div className="pp-roles" role="radiogroup" aria-label="Role">
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
          <b>{o.name}</b>
          <small>{o.note}</small>
        </label>
      ))}
    </div>
  );
}
