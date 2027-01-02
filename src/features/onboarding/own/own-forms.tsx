"use client";

import { Check, CircleAlert, Clock, FileText, Lock, MessageSquareText } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Req } from "@/shared/ui/field";
import { PhoneInput } from "@/shared/ui/phone-field";
import { removeFile, saveAnswer, submitForms, uploadFile, type OwnAnswer as Answer, type OwnForms as Forms, ownFileUrl } from "@/shared/api/my-onboarding";
import { addDays, formatDate, today } from "@/shared/lib/format";
import { errorText } from "@/shared/store/app-store";
import { FillButton } from "../practice";
import { fillSample, wantsSample } from "./samples";
import { shrink } from "./shrink";

export const ACCEPT = ".pdf,.jpg,.jpeg,.png";
export const MAX_BYTES = 5 * 1024 * 1024;

const isDone = (row: Answer) => !!(row.value || row.files.length || row.later_on);
/** A document somebody does not have yet never holds them up: they are asked for it every day once they work here. */
const holdsUp = (row: Answer) => row.kind !== "file" && row.is_required && !isDone(row);
const needed = (row: Answer) =>
  row.kind === "file" ? `${row.label} is required. Add a file.` : row.kind === "choice" ? `Choose one option for ${row.label.toLowerCase()}.` : `${row.label} is required.`;
export const fileSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** The forms of a new joiner, one after the other. Every answer is saved at once, so they can stop and go on later. */
export function OwnFormsWizard({ form, onSent }: { form: Forms; onSent: () => void }) {
  const [answers, setAnswers] = useState(form.answers);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(0);
  const [touched, setTouched] = useState(false);
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  /** Counts the test fillings, so that the fields show the new values. */
  const [filled, setFilled] = useState(0);
  const [filling, setFilling] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  /** Saves still on their way, so that Send never overtakes the last answer. */
  const running = useRef(new Set<Promise<unknown>>());
  /** What the server saved last and what went wrong. State is only up to date on the next drawing, which is too late for a check. */
  const latest = useRef(form.answers);
  const failures = useRef<Record<string, string>>({});

  const again = form.status === "sent_back";
  const names = [...new Set(answers.map((a) => a.form))];
  const steps = [...names, "Check and Send"];
  const showErrors = (all: Record<string, string>) => {
    failures.current = all;
    setErrors(all);
  };
  const setError = (id: string, text: string) => showErrors({ ...failures.current, [id]: text });

  /** Sends one change and shows what the server made of it. */
  const change = async (id: string, work: () => Promise<Answer>) => {
    setSaving((n) => n + 1);
    setTouched(true);
    setError(id, "");
    const job = work().then(
      (saved) => {
        latest.current = latest.current.map((row) => (row.id === id ? saved : row));
        setAnswers(latest.current);
        return true;
      },
      (error: unknown) => {
        setError(id, errorText(error));
        return false;
      },
    );
    running.current.add(job);
    const worked = await job;
    running.current.delete(job);
    setSaving((n) => n - 1);
    return worked;
  };

  /** The answers with everything saved. The field that was typed in last is saved when it loses the focus. */
  const settled = async () => {
    await new Promise((done) => setTimeout(done, 0));
    await Promise.all(running.current);
    return latest.current;
  };

  /** Marks what is missing. true when everything is there. */
  const check = async (rows: Answer[]) => {
    const current = await settled();
    const wrong: Record<string, string> = {};
    const failed = failures.current;
    for (const { id } of rows) {
      const row = current.find((r) => r.id === id) ?? rows.find((r) => r.id === id)!;
      if (failed[id] && failed[id] !== needed(row)) wrong[id] = failed[id];
      else if (holdsUp(row)) wrong[id] = needed(row);
      else if (again && row.can_change && !row.is_corrected && !(row.kind === "file" && !row.files.length))
        wrong[id] = `Correct ${row.label.toLowerCase()} as HR asked.`;
    }
    showErrors(wrong);
    const first = rows.find((r) => wrong[r.id]);
    if (first) document.getElementById(`q-${first.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    return !first;
  };

  const fill = async (rows: Answer[]) => {
    setFilling(true);
    // one after the other: every change locks the form for a moment
    const ids = rows.map((row) => row.id);
    for (const row of (await settled()).filter((r) => ids.includes(r.id) && wantsSample(r))) if (!(await change(row.id, () => fillSample(row)))) break;
    setFilled((n) => n + 1);
    setFilling(false);
  };
  /** The questions on the screen now. */
  const here = again ? answers.filter((a) => a.can_change) : answers.filter((a) => a.form === names[step]);
  const fillButton = form.practice && (filling || here.some(wantsSample)) ? <FillButton busy={filling} onClick={() => void fill(here)} /> : null;

  const go = (to: number) => {
    setStep(to);
    setReached((n) => Math.max(n, to));
    setProblem("");
    top.current?.scrollIntoView({ block: "start" });
  };
  const next = async () => {
    if (await check(answers.filter((a) => a.form === names[step]))) go(step + 1);
  };
  const send = async () => {
    if (sending) return;
    if (!agreed) return setProblem("Tick the box above to confirm your answers, then send.");
    setSending(true);
    setProblem("");
    if (await check(answers)) {
      try {
        await submitForms(form.notice.version);
        return onSent();
      } catch (error) {
        setProblem(errorText(error));
      }
    } else if (!again) setProblem("Something is still missing. Go back to the parts without a tick.");
    setSending(false);
  };

  const props = (row: Answer): QuestionProps => ({ row, error: errors[row.id], change, setError: (text) => setError(row.id, text) });
  const agree = (
    <label className="wl-agree">
      <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
      <span>
        My answers are correct. {form.notice.text}
      </span>
    </label>
  );
  const alert = (
    <p role="alert" className="wl-err">
      {problem}
    </p>
  );

  if (again) {
    return (
      <div ref={top}>
        <h1>{here.length === 1 ? "One Thing to Correct" : `${here.length} Things to Correct`}</h1>
        <p className="lead">HR asked for {here.length === 1 ? "this change" : "these changes"}. Everything else is fine.</p>
        {fillButton ? <div className="wl-gap">{fillButton}</div> : null}
        <ul className="wl-fixes">
          {here.map((row) => (
            <li key={row.id} className="wl-card" data-done={row.is_corrected || undefined}>
              <p className="wl-ask">
                {row.is_corrected ? <Check aria-hidden strokeWidth={2.6} /> : <MessageSquareText aria-hidden />}
                <span>
                  <b>{row.is_corrected ? "Corrected" : `${form.hr_name} asks`}</b>
                  {row.reason}
                </span>
              </p>
              <Questions key={filled} rows={[row]} props={props} />
            </li>
          ))}
        </ul>
        <section className="wl-card">
          {agree}
          {alert}
          <div className="wl-foot">
            <span className="wl-saved" role="status">
              {saving ? "Saving…" : touched ? "Saved" : ""}
            </span>
            <button type="button" className="wl-btn go" disabled={sending} onClick={() => void send()}>
              Send Again
            </button>
          </div>
        </section>
      </div>
    );
  }

  const last = step === names.length;
  const complete = (n: number) => n < names.length && !answers.some((a) => a.form === names[n] && holdsUp(a));
  /** Documents that are still to come. */
  const owed = answers.filter((a) => a.kind === "file" && a.is_required && !a.files.length);
  return (
    <div ref={top}>
      <h1>Welcome, {form.full_name.split(" ")[0]}</h1>
      <p className="lead">
        You join us {form.joining_on ? `on ${formatDate(form.joining_on)} ` : ""}as {form.job_title}. Please send {names.length === 1 ? "the form" : "the forms"} by {formatDate(form.due_on)}.
      </p>
      <div className="wl-layout">
        <ol className="wl-steps">
          {steps.map((name, n) => (
            <li key={name}>
              <button type="button" aria-current={n === step ? "step" : undefined} disabled={n > reached} data-done={n !== step && n <= reached && complete(n) ? "" : undefined} onClick={() => go(n)}>
                <i aria-hidden>{n !== step && n <= reached && complete(n) ? <Check strokeWidth={3} /> : n + 1}</i>
                {name}
              </button>
            </li>
          ))}
        </ol>
        <section className="wl-card">
          <div className="wl-title">
            <h2>{steps[step]}</h2>
            {fillButton}
          </div>
          {last ? (
            <>
              {names.map((name, n) => (
                <Summary key={name} name={name} rows={answers.filter((a) => a.form === name)} onChange={() => go(n)} />
              ))}
              {owed.length ? (
                <p className="wl-owed" role="status">
                  <Clock aria-hidden />
                  <span>
                    <b>{owed.length === 1 ? "1 document is not uploaded" : `${owed.length} documents are not uploaded`}.</b> You can still send. You will be
                    reminded every day until {owed.length === 1 ? "it is" : "they are"} in.
                  </span>
                </p>
              ) : null}
              {agree}
            </>
          ) : (
            <>
              {here.some((a) => a.kind === "file") ? (
                <p className="wl-note">
                  <Lock aria-hidden /> PDF, JPG or PNG up to 5 MB. Encrypted. Only HR and super admins can open them.
                </p>
              ) : null}
              <Questions key={filled} rows={here} props={props} />
            </>
          )}
          {alert}
          <div className="wl-foot">
            {step ? (
              <button type="button" className="wl-btn" onClick={() => go(step - 1)}>
                Back
              </button>
            ) : (
              <span />
            )}
            <span className="wl-saved" role="status">
              {saving ? "Saving…" : touched ? "Saved" : ""}
            </span>
            <button type="button" className="wl-btn go" disabled={sending} onClick={() => void (last ? send() : next())}>
              {last ? "Send to HR" : "Continue"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/** An answer as text. Files that were added are shown as links instead. */
const shownValue = (row: Answer) =>
  row.kind === "file"
    ? row.later_on ? `Comes on ${formatDate(row.later_on)}` : ""
    : row.kind === "date" && row.value
      ? formatDate(row.value)
      : row.value;

function Summary({ name, rows, onChange }: { name: string; rows: Answer[]; onChange: () => void }) {
  return (
    <div className="wl-sum">
      <div>
        <h3>{name}</h3>
        <button type="button" className="wl-link" aria-label={`Change ${name}`} onClick={onChange}>
          Change
        </button>
      </div>
      <dl>
        {rows.map((row) => (
          <div key={row.id}>
            <dt>{row.label}</dt>
            <dd data-missing={holdsUp(row) ? "" : undefined}>
              {row.files.length
                ? row.files.map((file) => (
                    <a key={file.id} className="wl-link" href={ownFileUrl(file.id)} target="_blank" rel="noreferrer">
                      {file.file_name}
                    </a>
                  ))
                : shownValue(row) || (row.is_required ? (row.kind === "file" ? "Upload later" : "Missing") : "–")}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ---------- questions ---------- */
interface QuestionProps {
  row: Answer;
  error?: string;
  change: (id: string, work: () => Promise<Answer>) => Promise<boolean>;
  setError: (text: string) => void;
}

function Questions({ rows, props }: { rows: Answer[]; props: (row: Answer) => QuestionProps }) {
  const typed = rows.filter((r) => r.kind !== "file");
  const files = rows.filter((r) => r.kind === "file");
  return (
    <>
      {typed.length ? (
        <div className="wl-fields">
          {typed.map((row) => (
            <Question key={row.id} {...props(row)} />
          ))}
        </div>
      ) : null}
      {files.length ? (
        <div className="wl-docs">
          {files.map((row) => (
            <DocumentRow key={row.id} {...props(row)} />
          ))}
        </div>
      ) : null}
    </>
  );
}

const required = (row: Answer) => (row.is_required ? <Req /> : null);
/** The youngest anybody may be, as the backend checks it. */
const LATEST_BIRTH = () => `${Number(today().slice(0, 4)) - 15}${today().slice(4)}`;
const AUTOFILL: Record<string, string> = { name: "name", phone: "tel", date_of_birth: "bday", address: "street-address" };

function Question({ row, error, change }: QuestionProps) {
  const id = useId();
  const [value, setValue] = useState(row.value ?? "");
  const wide = row.kind === "long_text" || row.kind === "choice" || row.fills === "name";
  const save = (text: string) => {
    if (text.trim() !== (row.value ?? "")) void change(row.id, () => saveAnswer(row.id, { value: text }));
  };
  const shared = {
    id,
    value,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-e` : undefined,
    autoComplete: (row.fills && AUTOFILL[row.fills]) || "off",
    onBlur: () => save(value),
  };
  return (
    <div className="wl-field" id={`q-${row.id}`} data-wide={wide ? "" : undefined}>
      {row.kind === "choice" ? (
        <fieldset aria-describedby={error ? `${id}-e` : undefined}>
          <legend>
            {row.label}
            {required(row)}
          </legend>
          <div className="wl-chips">
            {row.choices.map((choice) => (
              <label key={choice}>
                <input
                  type="radio"
                  name={id}
                  checked={value === choice}
                  onChange={() => {
                    setValue(choice);
                    save(choice);
                  }}
                />
                <span>{choice}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <>
          <label htmlFor={id}>
            {row.label}
            {required(row)}
          </label>
          {row.kind === "long_text" ? (
            <textarea {...shared} rows={3} maxLength={2000} onChange={(event) => setValue(event.target.value)} />
          ) : row.kind === "phone" ? (
            <PhoneInput {...shared} onChange={setValue} />
          ) : (
            <input
              {...shared}
              type={row.kind === "date" ? "date" : "text"}
              maxLength={200}
              max={row.kind !== "date" || !row.fills ? undefined : row.fills === "date_of_birth" ? LATEST_BIRTH() : today()}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
        </>
      )}
      {row.help ? <small>{row.help}</small> : null}
      {error ? (
        <p className="wl-err" id={`${id}-e`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function DocumentRow({ row, error, change, setError }: QuestionProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [over, setOver] = useState(false);
  const [later, setLater] = useState(!!row.later_on);
  const reason = row.reason && !row.is_corrected ? row.reason : "";
  const room = row.max_files - row.files.length;
  const isLater = later && !row.files.length;
  const state = error || reason ? "bad" : row.files.length ? "has" : row.later_on ? "wait" : undefined;
  const Icon = state === "bad" ? CircleAlert : state === "has" ? Check : state === "wait" ? Clock : FileText;

  const add = async (list: FileList | null) => {
    for (const picked of Array.from(list ?? []).slice(0, Math.max(room, 1))) {
      if (!/\.(pdf|jpe?g|png)$/i.test(picked.name)) return setError("This file type is not accepted. Add a PDF, JPG or PNG file.");
      setBusy(picked.name);
      const file = await shrink(picked);
      if (file.size > MAX_BYTES) {
        setBusy("");
        return setError("This file is larger than 5 MB. Add a smaller one.");
      }
      const worked = await change(row.id, () => uploadFile(row.id, file));
      setBusy("");
      if (!worked) return;
    }
  };
  return (
    <div
      className="wl-doc"
      id={`q-${row.id}`}
      data-state={state}
      data-over={over ? "" : undefined}
      onDragOver={(event) => {
        if (!room || busy) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (room && !busy) void add(event.dataTransfer.files);
      }}
    >
      <i aria-hidden>
        <Icon strokeWidth={2} />
      </i>
      <div>
        <b>
          {row.label}
          {required(row)}
        </b>
        {row.help || row.max_files > 1 ? (
          <small>{[row.help, row.max_files > 1 ? `Up to ${row.max_files} files` : ""].filter(Boolean).join(". ")}</small>
        ) : null}
      </div>
      <div className="acts">
        {row.may_come_later && !row.files.length ? (
          <button
            type="button"
            className="wl-link"
            onClick={() => {
              setLater(!later);
              if (later && row.later_on) void change(row.id, () => saveAnswer(row.id, { later_on: null }));
            }}
          >
            {later ? "I Have It Now" : "I Will Have It Later"}
          </button>
        ) : null}
        {room > 0 && !isLater ? (
          <button type="button" className="wl-btn s" disabled={!!busy} aria-label={`Choose a file for ${row.label}`} onClick={() => picker.current?.click()}>
            {row.files.length ? "Add File" : "Choose File"}
          </button>
        ) : null}
        <input
          ref={picker}
          type="file"
          accept={ACCEPT}
          multiple={room > 1}
          hidden
          onChange={(event) => {
            void add(event.target.files).finally(() => {
              if (picker.current) picker.current.value = "";
            });
          }}
        />
      </div>
      {row.files.map((file) => (
        <p className="file" key={file.id}>
          <span>{file.file_name}</span>
          <em>{fileSize(file.size_bytes)}</em>
          <a className="wl-link" href={ownFileUrl(file.id)} target="_blank" rel="noreferrer" aria-label={`View ${file.file_name}`}>
            View
          </a>
          <a className="wl-link" href={`${ownFileUrl(file.id)}?download=true`} aria-label={`Download ${file.file_name}`}>
            Download
          </a>
          <button type="button" className="wl-link" aria-label={`Remove ${file.file_name}`} onClick={() => void change(row.id, () => removeFile(row.id, file.id))}>
            Remove
          </button>
        </p>
      ))}
      {busy ? (
        <p className="file" role="status">
          <span>{busy}</span>
          <em>Uploading…</em>
        </p>
      ) : null}
      {isLater ? (
        <label className="when">
          I will have it on
          <input
            type="date"
            min={addDays(today(), 1)}
            defaultValue={row.later_on ?? ""}
            onChange={(event) => {
              const day = event.target.value;
              if (day.length === 10 && day > today()) void change(row.id, () => saveAnswer(row.id, { later_on: day }));
            }}
          />
        </label>
      ) : null}
      {error ? (
        <p className="wl-err" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
