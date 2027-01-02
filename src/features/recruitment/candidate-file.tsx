import { History as HistoryIcon, Mail, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { Markdown } from "@/shared/ui/markdown";
import { CALL_RESULTS } from "@/shared/config/options";
import { type CallOut, type CandidateFile } from "@/shared/api/recruitment";
import { dayOf, formatDate, formatDay, formatMoment, formatRupees, plural } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { Facts, InfoSection } from "./facts";

/** "₹9,00,000", with the split when HR noted one. */
const pay = (total: number, variable: number | null) =>
  `₹${formatRupees(total)}${variable === null ? "" : ` (₹${formatRupees(total - variable)} fixed + ₹${formatRupees(variable)} variable)`}`;

export function Calls({ calls }: { calls: CallOut[] }) {
  if (!calls.length) return null;
  return (
    <InfoSection title="Screening Calls" icon={Phone}>
      {calls.map((call) => (
        <Entry key={call.id} title={CALL_RESULTS.find((r) => r.value === call.outcome)?.label ?? "Call"} at={formatMoment(call.called_at)}>
          <Facts
            rows={[
              ["Called By", nameOf(call.called_by)],
              ["Callback", call.callback_at && formatMoment(call.callback_at)],
              ["Expected Pay", call.expected_pay !== null && pay(call.expected_pay, call.expected_pay_variable)],
              ["Current Pay", call.current_pay !== null && pay(call.current_pay, call.current_pay_variable)],
              ["Notice Period", call.notice_period_days !== null && plural(call.notice_period_days, "day")],
              ["Available From", call.can_join_from && formatDay(call.can_join_from)],
              ["Work Mode", call.work_mode],
              ["Relocation", call.willing_to_relocate === null ? null : call.willing_to_relocate ? "Willing to Relocate" : "Not Willing to Relocate"],
              ["Reason for Change", call.reason_for_moving, "wide"],
              ["Other Offers", call.other_offers, "wide"],
              ["Notes", call.notes && <Markdown text={call.notes} />, "wide"],
            ]}
          />
        </Entry>
      ))}
    </InfoSection>
  );
}

/** One call: how it went, when, and the facts under it. */
function Entry({ title, at, children }: { title: string; at: string; children?: ReactNode }) {
  return (
    <div className="pv-entry">
      <h4>{title}</h4>
      <time>{at}</time>
      {children}
    </div>
  );
}

const EMAIL_STATUS: Record<string, string> = { queued: "Sending", sent: "Sent", failed: "Not Delivered" };

export function Emails({ emails }: { emails: CandidateFile["emails"] }) {
  if (!emails.length) return null;
  return (
    <InfoSection title="Emails" icon={Mail}>
      <ul className="lines">
        {emails.map((email) => (
          <li key={email.id}>
            <b>{email.subject}</b>
            <span data-bad={email.status === "failed" ? "" : undefined}>{EMAIL_STATUS[email.status] ?? email.status}</span>
            <time>{formatDate(dayOf(email.created_at))}</time>
          </li>
        ))}
      </ul>
    </InfoSection>
  );
}

export function History({ items }: { items: CandidateFile["history"] }) {
  if (!items.length) return null;
  return (
    <InfoSection title="History" icon={HistoryIcon}>
      <ol className="steps">
        {items.map((entry, i) => (
          <li key={i}>
            <b>{entry.title}</b>
            <time>{formatMoment(entry.at)}</time>
            <span>{entry.by ? nameOf(entry.by) : "Automatic"}</span>
            {entry.note ? <p>{entry.note}</p> : null}
          </li>
        ))}
      </ol>
    </InfoSection>
  );
}
