"use client";

import { useRef, useState } from "react";
import { newRequestId } from "@/shared/api/client";
import { errorText, useApp } from "@/shared/store/app-store";

/** Sends a pop-up's form once, shows what went wrong inside it, and closes it when it worked. */
export function useSubmit() {
  const { openDialog, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Set at once, so a second press before the button is drawn again does nothing. */
  const sending = useRef(false);
  const last = useRef({ key: "", id: "" });

  /** The same id while the form stays the same, so sending it again after a lost answer is safe. */
  const requestId = (values: unknown) => {
    const key = JSON.stringify(values);
    if (last.current.key !== key) last.current = { key, id: newRequestId() };
    return last.current.id;
  };

  /** true when it worked. */
  const submit = async (work: () => Promise<unknown>, done?: string) => {
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
      openDialog(null);
      if (done) toast(done);
      return true;
    } catch (problem) {
      setError(errorText(problem));
      setBusy(false);
      return false;
    } finally {
      sending.current = false;
    }
  };
  return { busy, error, setError, submit, requestId };
}
