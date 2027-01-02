"use client";

import { AlignLeft, CalendarDays, FileUp, GripVertical, ListChecks, Pencil, Phone, Plus, Trash2, Type } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import type { Question, QuestionKind } from "@/shared/api/onboarding";
import { BLOOD_GROUPS, RELATIONS } from "@/shared/config/options";
import { errorText } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/controls";
import { TextAreaField, TextField } from "@/shared/ui/field";
import { SelectField } from "@/shared/ui/select";

const KINDS: Record<QuestionKind, { name: string; icon: typeof Pencil }> = {
  text: { name: "Short Text", icon: Type },
  long_text: { name: "Long Text", icon: AlignLeft },
  phone: { name: "Phone Number", icon: Phone },
  date: { name: "Date", icon: CalendarDays },
  choice: { name: "One of several choices", icon: ListChecks },
  file: { name: "File", icon: FileUp },
};
/** The right kind of answer for names that are also in the employee record. The backend links them by name. */
const USUAL: Record<string, QuestionKind> = {
  "phone": "phone",
  "phone number": "phone",
  "mobile": "phone",
  "mobile number": "phone",
  "contact number": "phone",
  "emergency contact number": "phone",
  "emergency contact phone": "phone",
  "emergency number": "phone",
  "emergency phone": "phone",
  "date of birth": "date",
  "birth date": "date",
  "birthday": "date",
  "dob": "date",
  "wedding anniversary": "date",
  "wedding date": "date",
  "wedding day": "date",
  "address": "long_text",
  "home address": "long_text",
  "current address": "long_text",
  "residential address": "long_text",
  "blood group": "choice",
  "blood type": "choice",
  "relation with emergency contact": "choice",
  "emergency contact relation": "choice",
  "emergency contact relationship": "choice",
  "relationship with emergency contact": "choice",
};
const plain = (label: string) => label.toLowerCase().replace(/\(.*?\)|[^a-z]/g, " ").replace(/ +/g, " ").trim();

/** key stays the same while a new question has no id yet. */
type Row = Question & { key: string };

const empty = (kind: QuestionKind): Question => ({
  id: null,
  fills: null,
  label: "",
  help: "",
  kind,
  choices: [],
  is_required: true,
  may_come_later: false,
  max_files: 1,
});

export interface FormValues {
  name: string;
  questions: Question[];
  /** The tick below the name. */
  ticked: boolean;
}

interface FormEditorProps {
  /** What to start from. */
  form?: Pick<FormValues, "name" | "questions">;
  tick?: { label: string; checked: boolean };
  saveLabel: string;
  /** Without it there is no Back button, because the page has a link for that. */
  onCancel?: () => void;
  onSave: (values: FormValues) => Promise<unknown>;
}

/** One form: its name, its questions and the files it asks for. */
export function FormEditor({ form, tick, saveLabel, onCancel, onSave }: FormEditorProps) {
  const [name, setName] = useState(form?.name ?? "");
  const [ticked, setTicked] = useState(tick?.checked ?? false);
  const [rows, setRows] = useState<Row[]>(() => (form?.questions ?? []).map((question, n) => ({ ...question, key: question.id ?? `copy-${n}` })));
  /** The question that is open. A new one has no row yet. */
  const [open, setOpen] = useState<{ key: string; question: Question }>();
  const [dragged, setDragged] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const added = useRef(0);

  const move = (key: string, to: number) =>
    setRows((now) => {
      const row = now.find((r) => r.key === key);
      if (!row || to < 0 || to >= now.length) return now;
      const next = now.filter((r) => r !== row);
      next.splice(to, 0, row);
      return next;
    });
  const moveWithKeys = (event: KeyboardEvent<HTMLElement>, row: Row, n: number) => {
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    const grip = event.currentTarget;
    move(row.key, n + by);
    // a row that moves in the page loses the focus
    requestAnimationFrame(() => grip.focus());
  };
  const change = (key: string, values: Partial<Question>) => setRows((now) => now.map((r) => (r.key === key ? { ...r, ...values } : r)));
  const add = (kind: QuestionKind) => {
    setError("");
    setOpen({ key: `new-${(added.current += 1)}`, question: empty(kind) });
  };
  const keep = (question: Question) => {
    const row = { ...question, key: open!.key };
    setRows((now) => (now.some((r) => r.key === row.key) ? now.map((r) => (r.key === row.key ? row : r)) : [...now, row]));
    setOpen(undefined);
  };
  const save = async () => {
    if (open) return setError("Finish the open question first.");
    if (!name.trim()) return setError("Give the form a name.");
    if (!rows.length) return setError("Add at least one question or file.");
    setError("");
    setBusy(true);
    try {
      const questions = rows.map(({ id, fills, label, help, kind, choices, is_required, may_come_later, max_files }) => ({
        id, fills, label, help, kind, choices, is_required, may_come_later, max_files,
      }));
      return await onSave({ name: name.trim(), questions, ticked });
    } catch (problem) {
      setError(errorText(problem));
    }
    setBusy(false);
  };
  const panel = open ? <QuestionPanel key={open.key} question={open.question} onCancel={() => setOpen(undefined)} onDone={keep} /> : null;
  const isNewOpen = !!open && !rows.some((row) => row.key === open.key);

  return (
    <div className="jn-editor">
      <header>
        <label className="jn-name">
          <input aria-label="Name of the form" placeholder="New form" value={name} maxLength={80} autoFocus={!name} spellCheck={false} onChange={(event) => setName(event.target.value)} />
          <Pencil aria-hidden />
        </label>
        <span>
          {onCancel ? <Button onClick={onCancel}>Back</Button> : null}
          <Button variant="primary" busy={busy} onClick={() => void save()}>
            {saveLabel}
          </Button>
        </span>
      </header>
      {tick ? (
        <label className="jn-hand">
          <input type="checkbox" checked={ticked} onChange={(event) => setTicked(event.target.checked)} />
          {tick.label}
        </label>
      ) : null}
      <p role="alert" className="text-[13.5px] text-(--st-danger) empty:hidden">
        {error}
      </p>
      <section className="pv-panel" aria-label="Questions and files">
        <ul>
          {rows.map((row, n) => {
            if (row.key === open?.key) return <li key={row.key} data-open="">{panel}</li>;
            const { name: kind, icon: Kind } = KINDS[row.kind];
            return (
              <li
                key={row.key}
                data-dragged={dragged === row.key || undefined}
                onDragOver={(event) => {
                  if (!dragged) return;
                  event.preventDefault();
                  if (dragged !== row.key) move(dragged, n);
                }}
                onDrop={(event) => event.preventDefault()}
              >
                <span
                  className="grip"
                  role="button"
                  tabIndex={0}
                  aria-label={`Move ${row.label}`}
                  title="Drag it, or use the arrow keys"
                  draggable
                  onKeyDown={(event) => moveWithKeys(event, row, n)}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", row.label);
                    event.dataTransfer.setDragImage(event.currentTarget.closest("li")!, 20, 24);
                    setDragged(row.key);
                  }}
                  onDragEnd={() => setDragged(undefined)}
                >
                  <GripVertical aria-hidden />
                </span>
                <i data-file={row.kind === "file" || undefined} role="img" aria-label={kind} title={kind}>
                  <Kind aria-hidden />
                </i>
                <b>{row.label}</b>
                <span className="req" data-on={row.is_required || undefined}>
                  Required
                  <Switch label={`${row.label} is required`} checked={row.is_required} onChange={(is_required) => change(row.key, { is_required })} />
                </span>
                <IconButton label={`Edit ${row.label}`} disabled={!!open} onClick={() => setOpen({ key: row.key, question: row })} icon={Pencil} />
                <IconButton label={`Remove ${row.label}`} disabled={!!open} onClick={() => setRows((now) => now.filter((r) => r.key !== row.key))} icon={Trash2} />
              </li>
            );
          })}
          {isNewOpen ? <li key={open.key} data-open="">{panel}</li> : null}
        </ul>
        {open ? null : (
          <div className="jn-add">
            <button type="button" onClick={() => add("text")}>
              <Plus aria-hidden />
              Add a Question
            </button>
            <button type="button" onClick={() => add("file")}>
              <FileUp aria-hidden />
              Add a File
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export function IconButton({ label, icon: Picture, ...props }: { label: string; icon: typeof Pencil; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="jn-icon" aria-label={label} title={label} {...props}>
      <Picture aria-hidden />
    </button>
  );
}

interface QuestionPanelProps {
  question: Question;
  onCancel: () => void;
  onDone: (question: Question) => void;
}

/** One question or file, open for editing in its place in the list. */
function QuestionPanel({ question, onCancel, onDone }: QuestionPanelProps) {
  const [values, setValues] = useState(question);
  /** The kind of answer, once HR has chosen one. Until then the name of the question suggests it. */
  const [picked, setPicked] = useState<QuestionKind>();
  const [choices, setChoices] = useState(question.choices.join("\n"));
  const [error, setError] = useState("");
  const set = (change: Partial<Question>) => setValues((now) => ({ ...now, ...change }));
  const isFile = question.kind === "file";
  const isNew = !question.id && !question.label;
  const label = values.label.trim();
  const kind = isNew && !isFile ? (picked ?? USUAL[plain(label)] ?? "text") : question.kind;
  /** The choices of these are the same for everybody, as in the employee record. */
  const fixed = kind !== "choice" ? null : /^blood (group|type)$/.test(plain(label)) ? BLOOD_GROUPS : /(emergency contact relation(ship)?|relation(ship)? with emergency contact)$/.test(plain(label)) ? RELATIONS : null;
  const done = () => {
    const list = fixed ?? choices.split("\n").map((choice) => choice.trim()).filter(Boolean);
    if (!label) return setError(isFile ? "Name the document." : "Write the question.");
    if (kind === "choice" && new Set(list).size < 2) return setError("Give at least two different choices.");
    // renamed, it may ask for something else, and the backend looks at the new name
    onDone({ ...values, kind, label, help: values.help.trim(), choices: kind === "choice" ? list : [], fills: label === question.label ? question.fills : null });
  };
  return (
    <div className="jn-question" role="group" aria-label={isNew ? (isFile ? "New file" : "New question") : `Edit ${question.label}`}>
      <div className={TWO_COLUMNS}>
        <TextField required label={isFile ? "Document" : "Question"} value={values.label} onChange={(text) => set({ label: text })} maxLength={120} autoFocus />
        {isFile ? (
          <SelectField
            label="Files"
            value={String(values.max_files)}
            onChange={(n) => set({ max_files: Number(n) })}
            options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 1 ? "One" : `Up to ${n}` }))}
          />
        ) : isNew ? (
          <SelectField
            label="Answer"
            value={kind}
            onChange={(value) => setPicked(value as QuestionKind)}
            options={Object.entries(KINDS).filter(([value]) => value !== "file").map(([value, { name }]) => ({ value, label: name }))}
          />
        ) : null}
        <div className={isFile || isNew ? "sm:col-span-2" : undefined}>
          <TextField label="Help text" value={values.help} onChange={(help) => set({ help })} maxLength={200} />
        </div>
      </div>
      {kind === "choice" && !fixed ? <TextAreaField label="Choices, one on each line" required value={choices} onChange={setChoices} rows={4} /> : null}
      <p role="alert" className="text-[13px] text-(--st-danger) empty:hidden">
        {error}
      </p>
      <div className="jn-ticks">
        <label className="jn-hand">
          <input type="checkbox" checked={values.is_required} onChange={(event) => set({ is_required: event.target.checked })} />
          Required
        </label>
        {isFile ? (
          <label className="jn-hand">
            <input type="checkbox" checked={values.may_come_later} onChange={(event) => set({ may_come_later: event.target.checked })} />
            May come later, with a date
          </label>
        ) : null}
        <span>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={done}>
            {isNew ? "Add" : "Done"}
          </Button>
        </span>
      </div>
    </div>
  );
}
