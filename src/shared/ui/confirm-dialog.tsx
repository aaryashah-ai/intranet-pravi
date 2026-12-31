"use client";

import { useEffect, useRef } from "react";
import { useApp } from "@/shared/store/app-store";
import { Button } from "./button";
import { Dialog } from "./dialog";

interface ConfirmDialogProps {
  title: string;
  note: string;
  /** Says what will happen, e.g. "Reject candidate". */
  confirmLabel: string;
  cancelLabel?: string;
  /** Return the promise of the work: the pop-up shows that it is running, and closes when it ends. It must not open another pop-up. */
  onConfirm: () => unknown;
}

/** Asks before something that cannot be undone. Open it with openDialog(<ConfirmDialog ... />). */
export function ConfirmDialog({ title, note, confirmLabel, cancelLabel = "Cancel", onConfirm }: ConfirmDialogProps) {
  const { openDialog } = useApp();
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  const confirm = async () => {
    await onConfirm();
    // the work may have opened another page, which closes this on its own
    if (shown.current) openDialog(null);
  };
  return (
    <Dialog title={title} note={note}>
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={() => openDialog(null)}>{cancelLabel}</Button>
        <Button
          variant="destructive"
          onClick={confirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
