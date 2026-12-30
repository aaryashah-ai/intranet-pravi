import { BLOOD_GROUPS } from "@/shared/config/options";

/** All blood groups at once, positive above negative. Pressing the chosen one again clears it. */
export function BloodGroupField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5" role="group" aria-label="Blood group">
      <span className="text-[13px] leading-5 font-medium">Blood group</span>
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
    </div>
  );
}
