"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { TextAreaField, TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { SelectField } from "@/shared/ui/select";
import { Tag } from "@/shared/ui/tag";
import { createTemplate, loadTemplates, templateKind, updateTemplate, type EmailKind, type Template } from "@/shared/api/recruitment";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { SettingsTabs } from "./settings-tabs";

const KINDS: { value: EmailKind; label: string }[] = [
  { value: "rejection", label: "Rejection emails" },
  { value: "on_hold", label: "On-hold emails" },
];

/** Wording of the emails HR sends to candidates who were not selected or are on hold. */
export function TemplatesView() {
  const { openDialog, run } = useApp();
  const { value: templates, error, reload } = useLoaded("templates", loadTemplates);
  const edit = (template?: Template) => openDialog(<TemplateDialog template={template} onSaved={reload} />);
  return (
    <>
      <PageHeader title="Email templates" note="HR picks one of these when they write to a candidate who was not selected or is on hold.">
        <Button variant="primary" onClick={() => edit()}>
          <Plus className="size-4" />
          New template
        </Button>
      </PageHeader>
      <SettingsTabs />
      {!templates ? (
        <LoadState error={error} onRetry={reload} />
      ) : templates.length ? (
        <div className="flex flex-col gap-5">
          {KINDS.map(({ value, label }) => {
            const rows = templates.filter((t) => templateKind(t) === value);
            return rows.length ? (
              <Panel key={value} title={label}>
                {rows.map((template) => (
                  <div key={template.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1 basis-[280px]">
                      <p className="flex items-center gap-2 text-[14px] font-medium">
                        {template.name}
                        {template.is_active ? null : <Tag>Not in use</Tag>}
                      </p>
                      <p className="mt-0.5 text-[13px] text-foreground/55">{template.subject}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={() => edit(template)}>Edit</Button>
                      <Button
                        onClick={() =>
                          void run(
                            async () => {
                              await updateTemplate(template.id, { is_active: !template.is_active });
                              await reload();
                            },
                            template.is_active ? "Template switched off" : "Template is in use",
                          )
                        }
                      >
                        {template.is_active ? "Switch off" : "Use again"}
                      </Button>
                    </div>
                  </div>
                ))}
              </Panel>
            ) : null;
          })}
        </div>
      ) : (
        <EmptyState title="No templates yet" note="Write the first one so HR can let candidates know." />
      )}
    </>
  );
}

function TemplateDialog({ template, onSaved }: { template?: Template; onSaved: () => Promise<void> }) {
  const { busy, error, setError, submit } = useSubmit();
  const [kind, setKind] = useState<EmailKind>("rejection");
  const [name, setName] = useState(template?.name ?? "");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const save = () => {
    if (!name.trim() || !subject.trim() || !body.trim()) return setError("Fill in every field.");
    const values = { name: name.trim(), subject: subject.trim(), body: body.trim() };
    void submit(async () => {
      await (template ? updateTemplate(template.id, values) : createTemplate(kind, values));
      await onSaved();
    }, "Template saved");
  };
  return (
    <Dialog
      title={template ? "Edit template" : "New template"}
      note="{{candidate_name}} and {{job_title}} are filled in for each candidate."
    >
      <DialogForm submitLabel="Save template" error={error} busy={busy} onSubmit={save}>
        {template ? null : <SelectField label="Used for" value={kind} onChange={(value) => setKind(value as EmailKind)} options={KINDS} />}
        <TextField label="Name (only your team sees it)" value={name} onChange={setName} />
        <TextField label="Subject" value={subject} onChange={setSubject} />
        <TextAreaField label="Message" rows={10} value={body} onChange={setBody} />
      </DialogForm>
    </Dialog>
  );
}
