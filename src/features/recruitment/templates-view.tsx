"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { can } from "@/shared/lib/access";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { FormattedField } from "@/shared/ui/markdown-field";
import { SubjectField } from "@/shared/ui/subject-field";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { SelectField } from "@/shared/ui/select";
import { Tag } from "@/shared/ui/tag";
import { createTemplate, isKind, loadTemplates, updateTemplate, type Template, type TemplateKind } from "@/shared/api/recruitment";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { AutomaticEmails } from "./automatic-emails";
import { SettingsTabs } from "./settings-tabs";

const KINDS: { value: TemplateKind; label: string }[] = [
  { value: "offer", label: "Offer emails" },
  { value: "candidate_rejection", label: "Rejection emails" },
  { value: "candidate_on_hold", label: "On-hold emails" },
];

/** Wording of the emails HR sends to candidates. */
export function TemplatesView() {
  const { me, openDialog } = useApp();
  const { value: templates, error, reload } = useLoaded("templates", loadTemplates);
  const edit = (template?: Template) => openDialog(<TemplateDialog template={template} onSaved={reload} />);
  return (
    <>
      <PageHeader title="Email Templates" note="Emails that go out by themselves, and wording HR starts from when they write to a candidate.">
        {can(me, "email_templates.create") ? (
        <Button variant="primary" onClick={() => edit()}>
          <Plus className="size-4" />
          New Template
        </Button>
        ) : null}
      </PageHeader>
      <SettingsTabs />
      <div className="mb-7">
        <AutomaticEmails />
      </div>
      {!templates ? (
        <LoadState error={error} onRetry={reload} />
      ) : templates.length ? (
        <div className="flex flex-col gap-7">
          {KINDS.map(({ value, label }) => (
            <TemplateList
              key={value}
              title={label}
              templates={templates.filter((t) => isKind(t, value))}
              onEdit={edit}
              onChanged={reload}
            />
          ))}
        </div>
      ) : (
        <EmptyState title="No Templates Yet" note="Write the first one for HR to start from." />
      )}
    </>
  );
}

interface TemplateListProps {
  title: string;
  templates: Template[];
  onEdit: (template: Template) => void;
  onChanged: () => Promise<void>;
}

function TemplateList({ title, templates, onEdit, onChanged }: TemplateListProps) {
  const { me, run } = useApp();
  if (!templates.length) return null;
  const toggle = ({ id, is_active }: Template) =>
    run(
      async () => {
        await updateTemplate(id, { is_active: !is_active });
        await onChanged();
      },
      is_active ? "Template switched off" : "Template is in use",
    );
  return (
    <Panel title={title}>
      {templates.map((template) => (
        <div key={template.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
          <div className="min-w-0 flex-1 basis-[280px]">
            <p className="flex items-center gap-2 text-[14px] font-medium">
              {template.name}
              {template.is_active ? null : <Tag>Not in use</Tag>}
            </p>
            <p className="mt-0.5 text-[13px] text-foreground/55">{template.subject}</p>
          </div>
          <div className="flex gap-2">
            {can(me, "email_templates.update") ? <Button onClick={() => onEdit(template)}>Edit</Button> : null}
            {can(me, "email_templates.delete") ? <Button onClick={() => toggle(template)}>{template.is_active ? "Switch Off" : "Use Again"}</Button> : null}
          </div>
        </div>
      ))}
    </Panel>
  );
}

function TemplateDialog({ template, onSaved }: { template?: Template; onSaved: () => Promise<void> }) {
  const { busy, error, setError, submit } = useSubmit();
  const [kind, setKind] = useState<TemplateKind>("offer");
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
      title={template ? "Edit Template" : "New Template"}
      note={'Coloured tags are filled in for each email. Type "/" to add one.'}
    >
      <DialogForm submitLabel="Save Template" error={error} busy={busy} onSubmit={save}>
        {template ? null : <SelectField label="For" required value={kind} onChange={(value) => setKind(value as TemplateKind)} options={KINDS} />}
        <TextField label="Name (only your team sees it)" required value={name} onChange={setName} />
        <SubjectField canInsert label="Subject" required value={subject} onChange={setSubject} />
        <FormattedField variables="insert" label="Message" required value={body} onChange={setBody} />
      </DialogForm>
    </Dialog>
  );
}
