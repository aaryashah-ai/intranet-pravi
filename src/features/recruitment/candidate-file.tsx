import { Download } from "lucide-react";
import type { ReactNode } from "react";
import { Markdown } from "@/shared/ui/markdown";
import { Panel } from "@/shared/ui/panel";
import { CALL_RESULTS } from "@/shared/config/options";
import { resumeUrl, type CallOut, type CandidateFile, type ResumeFile } from "@/shared/api/recruitment";
import { dayOf, formatDay, formatMoment, formatRupees, plural } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import { Facts } from "./facts";

/** The uploaded file. The browser can show a PDF here; Word files have to be downloaded. */
export function Documents({ files }: { files: ResumeFile[] }) {
  if (!files.length) {
    return <p className="px-4 py-3.5 text-[13.5px] text-foreground/55">No resume file is attached.</p>;
  }
  return files.map((file) => (
    <figure key={file.id} className="pv-doc">
      <figcaption className="mb-2 flex items-center justify-between gap-3 text-[13px]">
        <span className="min-w-0 truncate font-medium">{file.file_name}</span>
        <a href={resumeUrl(file, true)} download className="pv-link flex shrink-0 items-center gap-1.5">
          <Download className="size-3.5" />
          Download
        </a>
      </figcaption>
      {file.mime_type === "application/pdf" ? (
        // page width, without the strip of small pages
        <iframe src={`${resumeUrl(file)}#navpanes=0&view=FitH`} title={`Resume: ${file.file_name}`} />
      ) : null}
    </figure>
  ));
}

/** "₹9,00,000", with the split when HR noted one. */
const pay = (total: number, variable: number | null) =>
  `₹${formatRupees(total)}${variable === null ? "" : ` (₹${formatRupees(total - variable)} fixed + ₹${formatRupees(variable)} variable)`}`;

export function Calls({ calls }: { calls: CallOut[] }) {
  if (!calls.length) return null;
  return (
    <Panel title="Screening calls">
      {calls.map((call) => (
        <Entry key={call.id} title={CALL_RESULTS.find((r) => r.value === call.outcome)?.label ?? "Call"} at={formatMoment(call.called_at)}>
          <Facts
            rows={[
              ["Called by", nameOf(call.called_by)],
              ["Call back", call.callback_at && formatMoment(call.callback_at)],
              ["Expected pay", call.expected_pay !== null && pay(call.expected_pay, call.expected_pay_variable)],
              ["Current pay", call.current_pay !== null && pay(call.current_pay, call.current_pay_variable)],
              ["Notice", call.notice_period_days !== null && plural(call.notice_period_days, "day")],
              ["Can join from", call.can_join_from && formatDay(call.can_join_from)],
              ["Work mode", call.work_mode],
              ["Relocation", call.willing_to_relocate === null ? null : call.willing_to_relocate ? "Willing to relocate" : "Not willing"],
              ["Reason to move", call.reason_for_moving],
              ["Other offers", call.other_offers],
              ["Notes", call.notes && <Markdown text={call.notes} />],
            ]}
          />
        </Entry>
      ))}
    </Panel>
  );
}

/** One call, email or change: what it was, when, and the facts under it. */
function Entry({ title, at, children }: { title: string; at: string; children?: ReactNode }) {
  return (
    <div className="pv-entry">
      <h3>{title}</h3>
      <time>{at}</time>
      {children}
    </div>
  );
}

const EMAIL_STATUS: Record<string, string> = { queued: "On its way", sent: "Sent", failed: "Not delivered yet" };

export function Emails({ emails }: { emails: CandidateFile["emails"] }) {
  if (!emails.length) return null;
  return (
    <Panel title="Emails">
      {emails.map((email) => (
        <Entry key={email.id} title={email.subject} at={formatDay(dayOf(email.created_at))}>
          <Facts rows={[["Status", EMAIL_STATUS[email.status] ?? email.status]]} />
        </Entry>
      ))}
    </Panel>
  );
}

export function History({ items }: { items: CandidateFile["history"] }) {
  if (!items.length) return null;
  return (
    <Panel title="History">
      {items.map((entry, i) => (
        <Entry key={i} title={entry.title} at={formatMoment(entry.at)}>
          <Facts
            rows={[
              ["By", entry.by ? nameOf(entry.by) : "Automatic"],
              ["Note", entry.note],
            ]}
          />
        </Entry>
      ))}
    </Panel>
  );
}
