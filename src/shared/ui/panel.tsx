import { useId, type ReactNode } from "react";

interface PanelProps {
  title: string;
  description?: string;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

/** Titled group of rows. */
export function Panel({ title, description, action, footer, children }: PanelProps) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id={id}
            className="text-[15px] leading-6 font-semibold tracking-[-0.01em]"
          >
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-[13px] leading-5 text-foreground/55">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="pv-panel mt-3">
        <div className="divide-y divide-foreground/[0.07]">{children}</div>
        {footer ? (
          <div className="border-t border-foreground/[0.07] bg-(--paper) px-5 py-3 text-[13px] text-foreground/55">
            {footer}
          </div>
        ) : null}
      </div>
    </section>
  );
}

interface PanelRowProps {
  label: string;
  description?: string;
  htmlFor?: string;
  children: ReactNode;
}

/** Label and help on the left, a small control on the right. */
export function PanelRow({ label, description, htmlFor, children }: PanelRowProps) {
  const Label = htmlFor ? "label" : "p";
  return (
    <div className="flex items-center justify-between gap-5 px-5 py-3">
      <div className="min-w-0">
        <Label {...(htmlFor ? { htmlFor } : {})} className="block text-[14px] leading-5 font-medium">
          {label}
        </Label>
        {description ? <p className="text-[13px] leading-5 text-foreground/55">{description}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
