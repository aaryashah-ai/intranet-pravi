import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  note: string;
  children?: ReactNode;
}

export function PageHeader({ title, note, children }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.02em]">{title}</h1>
        <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.55] text-foreground/55">{note}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {children}
      </div>
    </header>
  );
}
