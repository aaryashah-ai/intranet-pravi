import type { Leave } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { Panel } from "@/shared/ui/panel";
import { MUTED } from "@/shared/ui/styles";
import { LeaveRow } from "./leave-row";

/** Changes when leave is added or decided, so the calendar is read again. */
export const stampOf = (leaves: Leave[]) => leaves.map((l) => l.id + l.status + (l.withdrawal?.status ?? "")).join();

interface LeavePanelProps {
  title: string;
  leaves: Leave[];
  empty: string;
  actions?: "decide" | "cancel";
  reload: () => Promise<void>;
}

export function LeavePanel({ title, leaves, empty, actions, reload }: LeavePanelProps) {
  return (
    <Panel title={title}>
      {leaves.length ? (
        leaves.map((leave) => <LeaveRow key={leave.id} leave={leave} actions={actions} onChanged={reload} />)
      ) : (
        <p className={cn("px-4 py-3.5 text-[13.5px]", MUTED)}>{empty}</p>
      )}
    </Panel>
  );
}
