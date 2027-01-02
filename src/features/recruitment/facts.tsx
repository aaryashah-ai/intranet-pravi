import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/** "wide" gives a long text the whole width. */
export type FactRow = [label: string, value: ReactNode, size?: "wide"];

interface FactsProps {
  rows: FactRow[];
  /** "fields" is a tidy grid, "strip" is one line of key facts. */
  look?: "fields" | "strip";
}

/** Each label sits on top of its value. Rows without a value are left out. */
export function Facts({ rows, look = "fields" }: FactsProps) {
  return (
    <dl className={cn("pv-facts", look)}>
      {rows
        .filter(([, value]) => value !== null && value !== undefined && value !== "" && value !== false)
        .map(([label, value, size]) => (
          <div key={label} data-wide={size === "wide" ? "" : undefined}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Keeps a field in its place when nothing is known, so every record reads the same way. */
export const orNone = (value: ReactNode) => value ?? <span className="none">Not Available</span>;

/** One titled part of a record. */
export function InfoSection({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section>
      <h3>
        <Icon aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  );
}
