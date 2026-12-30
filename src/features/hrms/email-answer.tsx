"use client";

import { useEffect, useRef, useState } from "react";
import { acceptFromEmail, type Leave } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { errorText, useApp } from "@/shared/store/app-store";
import { CARD } from "@/shared/ui/styles";
import { useDecide } from "./leave-decide";
import { asksToWithdraw, statusOf } from "./leave-row";

export interface Answer {
  how: "accept" | "reject";
  /** Proves that Approve was pressed in an email to this approver. */
  key?: string;
}

/** Finishes what a button in an email started: approves at once, or asks for the reason of a rejection. */
export function EmailAnswer({ leave, answer, onChanged }: { leave: Leave; answer: Answer; onChanged: () => Promise<void> }) {
  const { checkNotifications } = useApp();
  const { approve, reject, started } = useDecide(leave, onChanged);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    // reloading the page must not answer again
    window.history.replaceState(null, "", window.location.pathname);
    const name = leave.employee_name ?? "They";
    const withdrawal = asksToWithdraw(leave);
    const say = (text: string, isError = false) => {
      setMessage(text);
      setFailed(isError);
    };
    const accept = async (key: string) => {
      say(withdrawal ? "Approving the cancellation…" : "Approving the leave…");
      try {
        await acceptFromEmail(leave.id, key);
        say(`${withdrawal ? "Cancellation" : "Leave"} approved. ${name} will get an email about it.`);
        await onChanged();
        void checkNotifications();
      } catch (problem) {
        say(`Not approved. ${errorText(problem)}`, true);
      }
    };
    if (leave.status !== "pending" && !withdrawal) say(`Nothing to answer: this request is already ${statusOf(leave).toLowerCase()}.`);
    else if (answer.how === "reject") reject();
    // the days may have been worked, so this question comes first
    else if (started) approve();
    else if (answer.key) void accept(answer.key);
  });

  return message ? (
    <p role={failed ? "alert" : "status"} className={cn(CARD, "mb-5 bg-white px-4 py-3 text-[14px] font-medium", failed && "text-(--st-danger)")}>
      {message}
    </p>
  ) : null;
}
