"use client";

import { useApp } from "@/shared/store/app-store";
import { Button } from "./button";
import { Dialog } from "./dialog";

interface ConfirmDialogProps {
  title: string;
  note: string;
  /** Says what will happen, e.g. "Reject candidate". */
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
}

/** Asks before something that cannot be undone. Open it with openDialog(<ConfirmDialog ... />). */
export function ConfirmDialog({ title, note, confirmLabel, cancelLabel = "Cancel", onConfirm }: ConfirmDialogProps) {
  const { openDialog } = useApp();
  return (
    <Dialog title={title} note={note}>
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={() => openDialog(null)}>{cancelLabel}</Button>
        <Button
          variant="destructive"
          onClick={() => {
            openDialog(null);
            onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
