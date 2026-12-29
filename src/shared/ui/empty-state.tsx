export function EmptyState({ title, note }: { title: string; note: string }) {
  return (
    <div className="rounded-[14px] border border-dashed border-foreground/15 px-5 py-12 text-center">
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="mt-1 text-[13.5px] text-foreground/55">{note}</p>
    </div>
  );
}
