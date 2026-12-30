import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export type FactRow = [label: string, value: ReactNode];

/** Labels on the left, values on the right. Rows without a value are left out. */
export function Facts({ rows, className }: { rows: FactRow[]; className?: string }) {
  return (
    <dl className={cn("pv-facts", className)}>
      {rows
        .filter(([, value]) => value !== null && value !== undefined && value !== "" && value !== false)
        .map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}
