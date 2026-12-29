"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { LoadState } from "@/shared/ui/load-state";
import { SelectField } from "@/shared/ui/select";
import { can } from "@/shared/lib/access";
import { loadTemplates, sendRejection, type Template } from "@/shared/api/recruitment";
import type { Candidate } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

/** Tells a rejected candidate by email, in words HR has approved. */
export function RejectionDialog({ candidate, onSent }: { candidate: Candidate; onSent: () => void }) {
  const { me } = useApp();
  const { value, error, reload } = useLoaded("templates", loadTemplates);
  const templates = value?.filter((t) => t.is_active);
  return (
    <Dialog title="Send a rejection email" note={`To ${candidate.email}`}>
      {!templates ? (
        <LoadState error={error} onRetry={reload} />
      ) : templates.length ? (
        <SendForm candidate={candidate} templates={templates} onSent={onSent} />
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

function SendForm({ candidate, templates, onSent }: { candidate: Candidate; templates: Template[]; onSent: () => void }) {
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
          await sendRejection(requestId(id), candidate.id, id);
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
