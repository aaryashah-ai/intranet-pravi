"use client";

import { Button } from "@/shared/ui/button";
import { can } from "@/shared/lib/access";
import { sendInterviewEmailAgain } from "@/shared/api/recruitment";
import { formatMoment } from "@/shared/lib/format";
import type { Candidate, InterviewEmail, Round } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";

const KINDS: Record<InterviewEmail["kind"], string> = { scheduled: "invitation", rescheduled: "new time", cancelled: "cancellation" };
const ERRORS: Record<string, string> = { email_address_refused: "address refused", expired: "too late to send" };

function stateOf({ status, error, sent_at }: InterviewEmail) {
  if (status === "sent") return `sent ${sent_at ? formatMoment(sent_at) : ""}`;
  if (status === "queued") return "on its way";
  return `not delivered, ${ERRORS[error ?? ""] ?? "sending failed"}`;
}

/** Who was written to about this interview. Problems are open from the start. */
export function InterviewEmails({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { me, run, reloadCandidate } = useApp();
  const failed = round.emails.filter((e) => e.status === "failed").length;
  const waiting = round.emails.filter((e) => e.status === "queued").length;
  const again = (email: InterviewEmail) =>
    run(async () => {
      await sendInterviewEmailAgain(round, email.id);
      await reloadCandidate(candidate.id);
    }, "The email goes out in a minute", "Sending it again…");
  return (
    <details open={failed > 0}>
      <summary className="cursor-pointer">
        {failed ? <span className="text-(--st-danger)">{failed} not delivered</span> : waiting ? `${waiting} on the way` : `${round.emails.length} sent`}
      </summary>
      <ul className="mt-1.5 flex flex-col gap-1 text-[13px]">
        {round.emails.map((email) => (
          <li key={email.id}>
            {email.recipient}, {KINDS[email.kind]}: {stateOf(email)}
            {email.can_resend && can(me, "interviews.schedule") ? (
              <Button variant="ghost" className="ml-1 h-7 px-2 text-[13px]" onClick={() => again(email)}>
                Send again
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}
