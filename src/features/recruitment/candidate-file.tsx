import { Download } from "lucide-react";
import { Panel } from "@/shared/ui/panel";
import { MUTED } from "@/shared/ui/styles";
import { CALL_RESULTS } from "@/shared/config/options";
import { resumeUrl, type CallOut, type CandidateFile, type ResumeFile } from "@/shared/api/recruitment";
import { dayOf, formatDay, formatMoment, formatRupees, plural } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";

/** The uploaded file. The browser can show a PDF here; Word files have to be downloaded. */
export function Documents({ files }: { files: ResumeFile[] }) {
  if (!files.length) {
    return (
      <p className="px-4 py-3.5 text-[13.5px] text-foreground/55">No resume file is attached.</p>
    );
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

export function Calls({ calls }: { calls: CallOut[] }) {
  if (!calls.length) return null;
  const text = (c: CallOut) =>
    [
      c.callback_at && `Call back ${formatMoment(c.callback_at)}`,
      c.expected_pay !== null && `Expects ₹${formatRupees(c.expected_pay)}`,
      c.current_pay !== null && `Now ₹${formatRupees(c.current_pay)}`,
      c.notice_period_days !== null && `${plural(c.notice_period_days, "day")} notice`,
      c.can_join_from && `Can join from ${formatDay(c.can_join_from)}`,
      c.work_mode && `Prefers ${c.work_mode.toLowerCase()}`,
      c.willing_to_relocate && "Willing to relocate",
      c.reason_for_moving && `Moving because: ${c.reason_for_moving}`,
      c.other_offers && `Other offers: ${c.other_offers}`,
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <Panel title="Screening calls">
      <ul className="divide-y divide-foreground/[0.07]">
        {calls.map((call) => (
          <li key={call.id} className="px-4 py-3 text-[13px]">
            <span className="font-medium">{CALL_RESULTS.find((r) => r.value === call.outcome)?.label}</span>
            <span className={MUTED}>
              {" "}
              · {formatMoment(call.called_at)} · {nameOf(call.called_by)}
            </span>
            {text(call) ? <span className="block text-foreground/70">{text(call)}</span> : null}
            {call.notes ? <span className="block whitespace-pre-wrap text-foreground/70">{call.notes}</span> : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const EMAIL_STATUS: Record<string, string> = { queued: "On its way", sent: "Sent", failed: "Not delivered yet" };

export function Emails({ emails }: { emails: CandidateFile["emails"] }) {
  if (!emails.length) return null;
  return (
    <Panel title="Emails">
      {emails.map((email) => (
        <p key={email.id} className="px-4 py-3 text-[13px]">
          {email.subject}
          <span className={MUTED}>
            {" "}
            · {EMAIL_STATUS[email.status] ?? email.status} · {formatDay(dayOf(email.created_at))}
          </span>
        </p>
      ))}
    </Panel>
  );
}

export function History({ items }: { items: CandidateFile["history"] }) {
  if (!items.length) return null;
  return (
    <Panel title="History">
      <ol className="mx-5 my-4 border-l pl-4">
        {items.map((entry, i) => (
          <li key={i} className="relative pb-3 text-[13px] last:pb-0">
            <span aria-hidden className="absolute top-[7px] -left-[19.5px] size-1.5 rounded-full bg-foreground/40" />
            <span className="font-medium">{entry.title}</span>
            <span className="block text-foreground/55">
              {[entry.note, entry.by ? nameOf(entry.by) : "Automatic", formatMoment(entry.at)].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
