"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { LoadState } from "@/shared/ui/load-state";
import { Markdown } from "@/shared/ui/markdown";
import { SelectField } from "@/shared/ui/select";
import { can } from "@/shared/lib/access";
import { isKind, loadTemplates, sendCandidateEmail, type EmailKind, type Template } from "@/shared/api/recruitment";
import type { Candidate } from "@/shared/lib/types";
import { askedIn, filled, filledBody, knownValues, labelOf, type Values } from "@/shared/lib/variables";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { AskedValues, askedValues } from "./asked-values";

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
  const templates = value?.filter((t) => t.is_active && isKind(t, `candidate_${kind}`));
  return (
    <Dialog title={TITLES[kind]} note={`To ${candidate.email}`}>
      {!templates ? (
        <LoadState error={error} onRetry={reload} />
      ) : templates.length ? (
        <SendForm candidate={candidate} kind={kind} templates={templates} onSent={onSent} />
      ) : (
        <p className="text-[14px]">
          There is no email template yet.{" "}
          {can(me, "email_templates.read") ? (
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
  const { data, me } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [typed, setTyped] = useState<Values>({});
  const [id, setId] = useState(templates[0].id);
  const template = templates.find((t) => t.id === id)!;
  const asked = askedValues(template.subject, template.body, typed);
  const shown = {
    ...knownValues(candidate, data.jobs, me),
    // what is still open shows where it will be
    ...Object.fromEntries(askedIn(template.subject, template.body).map((key) => [key, typed[key]?.trim() || `[${labelOf(key)}]`])),
  };
  const send = () => {
    if (asked.problem) return setError(asked.problem);
    void submit(async () => {
      await sendCandidateEmail(kind, requestId([id, asked.values]), candidate.id, id, asked.values);
      onSent();
    }, "The email goes out in a minute");
  };
  return (
    <DialogForm
      submitLabel="Send email"
      error={error}
      busy={busy}
      onSubmit={send}
    >
      <SelectField label="Template" value={id} onChange={setId} options={templates.map((t) => ({ value: t.id, label: t.name }))} />
      <AskedValues subject={template.subject} body={template.body} values={typed} onChange={setTyped} />
      <div className="rounded-[12px] border p-4 text-[13.5px] leading-[1.6]">
        <p className="font-semibold">{filled(template.subject, shown)}</p>
        <div className="mt-2 text-foreground/75">
          <Markdown text={filledBody(template.body, shown)} />
        </div>
      </div>
    </DialogForm>
  );
}
