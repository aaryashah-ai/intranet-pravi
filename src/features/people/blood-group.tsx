import { BLOOD_GROUPS } from "@/shared/config/options";
import { Req } from "@/shared/ui/field";

/** All blood groups at once, positive above negative. Pressing the chosen one again clears it. */
export function BloodGroupField({ value, onChange, required, error }: { value: string; onChange: (value: string) => void; required?: boolean; error?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5" role="group" aria-label="Blood group">
      <span className="text-[13px] leading-5 font-medium">
        Blood group
        {required ? <Req /> : null}
      </span>
      <div className="pp-blood">
        {BLOOD_GROUPS.map((group) => (
          <button
            key={group}
            type="button"
            aria-pressed={group === value}
            aria-label={group.replace("+", " positive").replace("-", " negative")}
            onClick={() => onChange(group === value ? "" : group)}
          >
            {group.slice(0, -1)}
            <sup>{group.endsWith("+") ? "+" : "−"}</sup>
          </button>
        ))}
      </div>
      {error ? <p className="pv-err">{error}</p> : null}
    </div>
  );
}
