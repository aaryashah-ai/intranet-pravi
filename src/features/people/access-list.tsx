import { Check, Lock } from "lucide-react";
import { PERMISSION_NAMES, type Permission } from "@/shared/lib/access";

/** Access shown as a list: greyed out when the role brings it, blue when it was added for this person. */
export function AccessList({ label, powers, included = false }: { label: string; powers: Permission[]; included?: boolean }) {
  return (
    <div className="pp-access" data-included={included || undefined}>
      <h4>
        {included ? <Lock aria-hidden className="size-3.5" /> : null}
        {label}
      </h4>
      <ul aria-label={label}>
        {powers.map((p) => (
          <li key={p}>
            <Check aria-hidden className="size-3.5" />
            {PERMISSION_NAMES[p]}
          </li>
        ))}
      </ul>
    </div>
  );
}
