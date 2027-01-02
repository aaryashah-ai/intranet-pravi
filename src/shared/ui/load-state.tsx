import { Button } from "./button";

/** Shown in place of a page or panel until its data is here. */
export function LoadState({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  if (!error) {
    return (
      <p role="status" className="px-1 py-8 text-[14px] text-foreground/50">
        Loading…
      </p>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 px-1 py-8 text-[14px]">
      {error}
      {onRetry ? <Button onClick={onRetry}>Try Again</Button> : null}
    </div>
  );
}
