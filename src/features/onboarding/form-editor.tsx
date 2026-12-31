"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import { loadQuestions, saveQuestions, type Audience, type FormSection, type Question, type QuestionKind } from "@/shared/api/onboarding";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextAreaField, TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { SelectField } from "@/shared/ui/select";

const SECTIONS: { id: FormSection; name: string; add: string }[] = [
  { id: "details", name: "Personal details", add: "Add a question" },
  { id: "documents", name: "Documents", add: "Add a document" },
];
const KINDS: Record<QuestionKind, string> = {
  text: "Short text",
  long_text: "Long text",
  phone: "Phone number",
  date: "Date",
  choice: "One of several choices",
  file: "File",
};
const AUDIENCES: Record<Audience, string> = { everyone: "Everyone", experienced: "Experienced people", freshers: "Freshers" };
/** The employee record cannot be made without these. The backend checks the same. */
const ALWAYS = ["name", "date_of_birth", "phone", "address", "emergency_contact_name", "emergency_contact_phone"];

/** key stays the same while a new question has no id yet. */
type Row = Question & { key: string };

/** The two forms of new joiners. What was already sent keeps its questions. */
export function FormEditor() {
  const { value, error, reload } = useLoaded("onboarding-form", loadQuestions);
  return (
    <>
      <Link className="jn-back" href="/people/joiners">
        ← New joiners
      </Link>
      {value ? <Editor questions={value} /> : <LoadState error={error} onRetry={reload} />}
    </>
  );
}

const toRows = (questions: Question[]): Row[] => questions.map((question) => ({ ...question, key: question.id! }));

function Editor({ questions }: { questions: Question[] }) {
  const { openDialog, toast } = useApp();
  const [saved, setSaved] = useState(() => toRows(questions));
  const [rows, setRows] = useState(saved);
  const [busy, setBusy] = useState(false);
  const added = useRef(0);
  const isChanged = JSON.stringify(rows) !== JSON.stringify(saved);

  const move = (row: Row, by: 1 | -1) =>
    setRows((now) => {
      const mine = now.filter((r) => r.section === row.section);
      const other = mine[mine.findIndex((r) => r.key === row.key) + by];
      return other ? now.map((r) => (r.key === row.key ? other : r.key === other.key ? row : r)) : now;
    });
  const edit = (row?: Row, section: FormSection = "details") =>
    openDialog(
      <QuestionDialog
        section={row?.section ?? section}
        question={row}
        onSave={(question) => setRows((now) => (row ? now.map((r) => (r.key === row.key ? { ...question, key: row.key } : r)) : [...now, { ...question, key: `new-${(added.current += 1)}` }]))}
      />,
    );
  const save = async () => {
    setBusy(true);
    try {
      const values = SECTIONS.flatMap((section) => rows.filter((row) => row.section === section.id)).map(
        ({ id, section, label, help, kind, choices, is_required, audience, may_come_later, max_files }) => ({
          id, section, label, help, kind, choices, is_required, audience, may_come_later, max_files,
        }),
      );
      const next = toRows(await saveQuestions(values));
      setSaved(next);
      setRows(next);
      toast("Saved for the next new joiners");
    } catch (problem) {
      toast(errorText(problem), { durationMs: 7000 });
    }
    setBusy(false);
  };

  return (
    <>
      <PageHeader title="Onboarding forms" note="Forms that were already sent keep their questions.">
        {isChanged ? <Button onClick={() => setRows(saved)}>Undo changes</Button> : null}
        <Button variant="primary" disabled={!isChanged} busy={busy} onClick={() => void save()}>
          Save both forms
        </Button>
      </PageHeader>
      <div className="jn-form">
        {SECTIONS.map((section) => {
          const mine = rows.filter((row) => row.section === section.id);
          return (
            <section key={section.id} className="pv-panel" aria-label={section.name}>
              <div className="jn-sec">
                <h2>{section.name}</h2>
                <Button onClick={() => edit(undefined, section.id)}>
                  <Plus className="size-4" />
                  {section.add}
                </Button>
              </div>
              {mine.length ? (
                <ul>
                  {mine.map((row, n) => (
                    <li key={row.key}>
                      <span>
                        <b>{row.label}</b>
                        <small>
                          {[
                            KINDS[row.kind],
                            row.max_files > 1 ? `up to ${row.max_files}` : "",
                            row.audience === "everyone" ? "" : `${AUDIENCES[row.audience].toLowerCase()} only`,
                            row.may_come_later ? "may come later" : "",
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </small>
                      </span>
                      <em data-on={row.is_required || undefined}>{row.is_required ? "Required" : "Optional"}</em>
                      <Icon label={`Move ${row.label} up`} disabled={!n} onClick={() => move(row, -1)} icon={ArrowUp} />
                      <Icon label={`Move ${row.label} down`} disabled={n === mine.length - 1} onClick={() => move(row, 1)} icon={ArrowDown} />
                      <Icon label={`Edit ${row.label}`} onClick={() => edit(row)} icon={Pencil} />
                      <Icon
                        label={row.fills && ALWAYS.includes(row.fills) ? `${row.label} is needed for the employee record` : `Remove ${row.label}`}
                        disabled={!!row.fills && ALWAYS.includes(row.fills)}
                        onClick={() => setRows((now) => now.filter((r) => r.key !== row.key))}
                        icon={Trash2}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Nothing here yet.</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function Icon({ label, icon: Picture, ...props }: { label: string; icon: typeof Pencil; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}>
      <Picture aria-hidden />
    </button>
  );
}

function QuestionDialog({ section, question, onSave }: { section: FormSection; question?: Row; onSave: (question: Question) => void }) {
  const { busy, error, setError, submit } = useSubmit();
  const [values, setValues] = useState<Question>(
    question ?? {
      id: null,
      fills: null,
      section,
      label: "",
      help: "",
      kind: section === "documents" ? "file" : "text",
      choices: [],
      is_required: true,
      audience: "everyone",
      may_come_later: false,
      max_files: 1,
    },
  );
  const [choices, setChoices] = useState(values.choices.join("\n"));
  const set = (change: Partial<Question>) => setValues((now) => ({ ...now, ...change }));
  const isFile = values.kind === "file";
  const fixed = !!values.fills;
  const save = () => {
    const list = choices.split("\n").map((choice) => choice.trim()).filter(Boolean);
    if (!values.label.trim()) return setError(isFile ? "Name the document." : "Write the question.");
    if (values.kind === "choice" && new Set(list).size < 2) return setError("Give at least two different choices.");
    void submit(async () => onSave({ ...values, label: values.label.trim(), help: values.help.trim(), choices: values.kind === "choice" ? list : [] }));
  };
  return (
    <Dialog title={question ? `Edit: ${question.label}` : section === "documents" ? "Add a document" : "Add a question"}>
      <DialogForm submitLabel={question ? "Done" : "Add"} error={error} busy={busy} onSubmit={save}>
        <TextField label={isFile ? "Document" : "Question"} value={values.label} onChange={(label) => set({ label })} maxLength={120} />
        <TextField label="Help below it (optional)" value={values.help} onChange={(help) => set({ help })} maxLength={200} />
        <div className={TWO_COLUMNS}>
          {/* a saved question keeps its kind, because answers of that kind exist */}
          {values.id ? null : (
            <SelectField
              label="Answer"
              value={values.kind}
              onChange={(kind) => set({ kind: kind as QuestionKind, may_come_later: false, max_files: 1 })}
              options={Object.entries(KINDS).filter(([kind]) => kind !== "file" || section === "documents").map(([value, label]) => ({ value, label }))}
            />
          )}
          {fixed ? null : (
            <SelectField label="Asked of" value={values.audience} onChange={(audience) => set({ audience: audience as Audience })} options={Object.entries(AUDIENCES).map(([value, label]) => ({ value, label }))} />
          )}
          {isFile ? (
            <SelectField label="Files" value={String(values.max_files)} onChange={(n) => set({ max_files: Number(n) })} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 1 ? "One" : `Up to ${n}` }))} />
          ) : null}
        </div>
        {values.kind === "choice" && !fixed ? <TextAreaField label="Choices, one on each line" value={choices} onChange={setChoices} rows={4} /> : null}
        {values.fills && ALWAYS.includes(values.fills) ? null : (
          <label className="jn-hand">
            <input type="checkbox" checked={values.is_required} onChange={(event) => set({ is_required: event.target.checked })} />
            Required
          </label>
        )}
        {isFile ? (
          <label className="jn-hand">
            <input type="checkbox" checked={values.may_come_later} onChange={(event) => set({ may_come_later: event.target.checked })} />
            May come later, with a date
          </label>
        ) : null}
      </DialogForm>
    </Dialog>
  );
}
