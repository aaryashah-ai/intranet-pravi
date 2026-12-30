import type { ReactNode } from "react";

export function EmptyState({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-dashed border-foreground/15 px-5 py-12 text-center">
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="mt-1 text-[13.5px] text-foreground/55">{note}</p>
      {children ? <div className="mt-5 flex justify-center">{children}</div> : null}
    </div>
  );
}
