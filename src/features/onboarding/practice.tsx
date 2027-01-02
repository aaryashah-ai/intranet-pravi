"use client";

import { Check, FlaskConical } from "lucide-react";
import { practiceLink, type Would } from "@/shared/api/onboarding";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";

/** Marks everything that is only pretended on staging and local, so nobody takes it for the real thing. */
export function PracticeLabel() {
  return (
    <span className="jn-practice">
      <FlaskConical aria-hidden />
      Practice
    </span>
  );
}

/** Practice mode: types invented details, so that testers get to the next step quickly. */
export function FillButton({ busy, onClick }: { busy?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="jn-fill" disabled={busy} onClick={onClick}>
      <FlaskConical aria-hidden />
      {busy ? "Filling…" : "Fill Test Details"}
    </button>
  );
}

interface WouldDialogProps {
  title: string;
  would: Would[];
  /** Offers the page that the first email would link to. */
  joinerId?: string;
}

/** Practice mode: what happened here, and what would happen in production. */
export function WouldDialog({ title, would, joinerId }: WouldDialogProps) {
  const { openDialog } = useApp();
  const { busy, error, submit } = useSubmit();
  const open = () => {
    // opened now, because browsers block a window that opens after a pause
    const tab = window.open("about:blank", "_blank");
    void submit(async () => {
      try {
        const path = await practiceLink(joinerId!);
        if (tab) tab.location.href = path;
        else window.location.href = path;
      } catch (problem) {
        tab?.close();
        throw problem;
      }
    });
  };
  return (
    <Dialog title={title}>
      <p className="jn-practice-line">
        <PracticeLabel />
        Nothing happens at Google and no email is sent.
      </p>
      <ul className="jn-would">
        {would.map((item) => (
          <li key={item.title + item.detail}>
            <i aria-hidden>
              <Check strokeWidth={2.6} />
            </i>
            <span>
              <b>{item.title}</b>
              {item.detail}
            </span>
          </li>
        ))}
      </ul>
      <p role="alert" className="mt-3 text-[13px] text-(--st-danger) empty:hidden">
        {error}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button onClick={() => openDialog(null)}>Close</Button>
        {joinerId ? (
          <Button variant="primary" busy={busy} onClick={open}>
            See It as the New Joiner
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}
