"use client";

import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadForms, removeForm, saveForm, type FormTemplate } from "@/shared/api/onboarding";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { can } from "@/shared/lib/access";
import { FormEditor, IconButton } from "./form-editor";
import { JoinersTabs } from "./joiners-tabs";

const LIST = "/people/joiners/forms";

/** "8 questions, 2 files" */
export function contents({ questions }: Pick<FormTemplate, "questions">) {
  const files = questions.filter((row) => row.kind === "file").length;
  const count = (n: number, name: string) => (n ? [`${n} ${name}${n === 1 ? "" : "s"}`] : []);
  return [...count(questions.length - files, "question"), ...count(files, "file")].join(", ");
}

/** Every form that HR can send to a new joiner. */
export function FormTemplates() {
  const router = useRouter();
  const { me, openDialog, toast } = useApp();
  const { value: forms, error, reload } = useLoaded("onboarding-forms", loadForms);
  const remove = async (form: FormTemplate) => {
    try {
      await removeForm(form.id);
      toast(`${form.name} deleted`);
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
    }
    await reload();
  };
  const ask = (form: FormTemplate) =>
    openDialog(
      <ConfirmDialog
        title={`Delete ${form.name}?`}
        note="New joiners who already have this form keep it."
        confirmLabel="Delete Form"
        onConfirm={() => void remove(form)}
      />,
    );
  return (
    <>
      <PageHeader title="Form Templates" note="HR adds these when onboarding starts. Forms that were already sent stay as they are.">
        {can(me, "onboarding_forms.create") ? (
          <Button variant="primary" onClick={() => router.push(`${LIST}/new`)}>
            <Plus className="size-4" />
            New Form
          </Button>
        ) : null}
      </PageHeader>
      <JoinersTabs />
      {!forms ? (
        <LoadState error={error} onRetry={reload} />
      ) : forms.length ? (
        <div className="jn-form">
          <section className="pv-panel" aria-label="Form templates">
            <ul>
              {forms.map((form) => (
                <li key={form.id}>
                  <span>
                    <Link href={`${LIST}/${form.id}`}>{form.name}</Link>
                    <small>{contents(form)}</small>
                  </span>
                  {can(me, "onboarding_forms.update") ? <IconButton label={`Edit ${form.name}`} icon={Pencil} onClick={() => router.push(`${LIST}/${form.id}`)} /> : null}
                  {can(me, "onboarding_forms.create") ? <IconButton label={`Copy ${form.name}`} icon={Copy} onClick={() => router.push(`${LIST}/new?copy=${form.id}`)} /> : null}
                  {can(me, "onboarding_forms.delete") ? <IconButton label={`Delete ${form.name}`} icon={Trash2} onClick={() => ask(form)} /> : null}
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <EmptyState title="No Forms Yet" note="Make the first one, then add it when you start onboarding." />
      )}
    </>
  );
}

/** One template on its own page. id is "new" for another one, with copyOf to start from what exists. */
export function FormTemplatePage({ id, copyOf }: { id: string; copyOf?: string }) {
  const router = useRouter();
  const { me, toast } = useApp();
  const mayChange = can(me, id === "new" ? "onboarding_forms.create" : "onboarding_forms.update");
  const { value: forms, error, reload } = useLoaded("onboarding-forms", loadForms);
  const isNew = id === "new";
  const source = forms?.find((form) => form.id === (isNew ? copyOf : id));
  const form = !source || !isNew ? source : asCopy(source, forms!);
  return (
    <>
      <Link className="jn-back" href={LIST}>
        ← Form Templates
      </Link>
      {!forms ? (
        <LoadState error={error} onRetry={reload} />
      ) : !isNew && !form ? (
        <EmptyState title="This Form Was Deleted" note="Choose another one under Form templates." />
      ) : (
        <fieldset className="contents" disabled={!mayChange}>
        <FormEditor
          form={form}
          tick={{ label: "Add to every new joiner by default", checked: form?.is_default ?? false }}
          saveLabel="Save Form"
          onSave={async ({ ticked, ...values }) => {
            const saved = await saveForm(isNew ? null : id, { ...values, is_default: ticked });
            toast(`${saved.name} saved`);
            router.push(LIST);
          }}
        />
        </fieldset>
      )}
    </>
  );
}

function asCopy(form: FormTemplate, forms: FormTemplate[]): FormTemplate {
  const used = forms.map(({ name }) => name.toLowerCase());
  let name = `${form.name} copy`.slice(0, 80);
  for (let n = 2; used.includes(name.toLowerCase()); n += 1) name = `${form.name.slice(0, 70)} copy ${n}`;
  return { id: "", name, is_default: false, questions: form.questions.map((row) => ({ ...row, id: null })) };
}
