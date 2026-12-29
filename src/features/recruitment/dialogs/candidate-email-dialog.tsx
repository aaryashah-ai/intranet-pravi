"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { LoadState } from "@/shared/ui/load-state";
import { SelectField } from "@/shared/ui/select";
import { can } from "@/shared/lib/access";
import { loadTemplates, sendCandidateEmail, templateKind, type EmailKind, type Template } from "@/shared/api/recruitment";
import type { Candidate } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

const TITLES: Record<EmailKind, string> = { rejection: "Send a rejection email", on_hold: "Send an on-hold email" };

interface Props {
  candidate: Candidate;
  kind: EmailKind;
  onSent: () => void;
}

/** Tells a candidate by email that they were not selected or are on hold, in words HR has approved. */
export function CandidateEmailDialog({ candidate, kind, onSent }: Props) {
  const { me } = useApp();
  const { value, error, reload } = useLoaded("templates", loadTemplates);
  const templates = value?.filter((t) => t.is_active && templateKind(t) === kind);
  return (
    <Dialog title={TITLES[kind]} note={`To ${candidate.email}`}>
      {!templates ? (
        <LoadState error={error} onRetry={reload} />
      ) : templates.length ? (
        <SendForm candidate={candidate} kind={kind} templates={templates} onSent={onSent} />
      ) : (
        <p className="text-[14px]">
          There is no email template yet.{" "}
          {can(me, "templates.edit") ? (
            <Link href="/recruitment/templates" className="pv-link">
              Write one
            </Link>
          ) : (
            "Ask an admin to write one."
          )}
        </p>
      )}
    </Dialog>
  );
}

function SendForm({ candidate, kind, templates, onSent }: Props & { templates: Template[] }) {
  const { busy, error, submit, requestId } = useSubmit();
  const [id, setId] = useState(templates[0].id);
  const template = templates.find((t) => t.id === id)!;
  const values: Record<string, string> = { candidate_name: candidate.name, job_title: candidate.jobTitle };
  const filled = (text: string) => text.replace(/{{\s*([a-z_]+)\s*}}/g, (all, key: string) => values[key] ?? all);
  return (
    <DialogForm
      submitLabel="Send email"
      error={error}
      busy={busy}
      onSubmit={() =>
        void submit(async () => {
          await sendCandidateEmail(kind, requestId(id), candidate.id, id);
          onSent();
        }, "The email goes out in a minute")
      }
    >
      <SelectField label="Template" value={id} onChange={setId} options={templates.map((t) => ({ value: t.id, label: t.name }))} />
      <div className="rounded-[12px] border p-4 text-[13.5px] leading-[1.6]">
        <p className="font-semibold">{filled(template.subject)}</p>
        <p className="mt-2 whitespace-pre-wrap text-foreground/75">{filled(template.body)}</p>
      </div>
    </DialogForm>
  );
}
