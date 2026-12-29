import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

interface TickProps extends Omit<ComponentProps<"input">, "type"> {
  /** "radio" when only one of a group can be ticked. */
  type?: "checkbox" | "radio";
  /** Small line under the label. */
  note?: string;
  children: ReactNode;
}

/** Tick box with its label. Put several in a "ticks" list on a full-page form. */
export function Tick({ type = "checkbox", note, children, ...props }: TickProps) {
  return (
    <label>
      <input type={type} {...props} />
      <i aria-hidden>
        <Check strokeWidth={3.5} />
      </i>
      <span>
        {children}
        {note ? <small>{note}</small> : null}
      </span>
    </label>
  );
}
