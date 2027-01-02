"use client";

import { FileText, Lock, Mail, Pencil, Plus, UserPlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NOBODY, TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import {
  checkAddress,
  loadForms,
  loadOnboardingSetup,
  saveForm,
  startJoiner,
  type FormTemplate,
  type JoinerResult,
  type OnboardingSetup,
} from "@/shared/api/onboarding";
import { ApiError } from "@/shared/api/client";
import { isDay } from "@/shared/lib/days";
import { addDays, initials, today } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { DateField } from "@/shared/ui/date-field";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { Field, inputClass, TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { MenuButton } from "@/shared/ui/menu-button";
import { FormEditor, IconButton, type FormValues } from "./form-editor";
import { contents } from "./form-templates";
import { dueDay, newPlan, PlanFields, planValues } from "./plan-fields";
import { FillButton, WouldDialog } from "./practice";

/** A form of this person: a template as it is, or changed for them only. */
interface Chosen extends Pick<FormValues, "name" | "questions"> {
  key: string;
  /** The template it comes from. */
  id: string | null;
  isOwn: boolean;
}
/** The form that is open for a change, or a new one. */
type Editing = Chosen | "new" | null;

const asChosen = ({ id, name, questions }: FormTemplate): Chosen => ({ key: id, id, name, questions, isOwn: false });

interface StartDialogProps {
  /** Somebody who accepted an offer. Without it, HR types who it is. */
  applicationId?: string;
  name?: string;
  onStarted: () => unknown;
}

/** The company account first: with it the new joiner signs in and fills in the forms that HR adds here. */
export function StartDialog({ applicationId, name, onStarted }: StartDialogProps) {
  const { value: setup, error, reload } = useLoaded(`onboarding-${applicationId ?? "new"}`, () => loadOnboardingSetup(applicationId));
  const forms = useLoaded("onboarding-forms", loadForms);
  const [editing, setEditing] = useState<Editing>(null);
  const start = name ? "Start Onboarding" : "Add a New Joiner";
  const role = setup?.candidate?.job_title;
  return (
    <Dialog
      title={editing ? `${editing === "new" ? "New Form" : "Edit Form"} for ${name ?? "this person"}` : start}
      note={editing ? (editing === "new" ? undefined : "The template stays as it is.") : [name, role].filter(Boolean).join(" · ") || undefined}
      icon={editing ? <FileText /> : name ? <span className="text-[14px] font-semibold">{initials(name)}</span> : <UserPlus />}
      wide
    >
      {setup && forms.value ? (
        <StartForm applicationId={applicationId} setup={setup} templates={forms.value} editing={editing} onEdit={setEditing} onStarted={onStarted} />
      ) : (
        <LoadState error={error ?? forms.error} onRetry={() => void Promise.all([reload(), forms.reload()])} />
      )}
    </Dialog>
  );
}

interface StartFormProps {
  applicationId?: string;
  setup: OnboardingSetup;
  templates: FormTemplate[];
  editing: Editing;
  onEdit: (form: Editing) => void;
  onStarted: () => unknown;
}

function StartForm({ applicationId, setup, templates: loaded, editing, onEdit, onStarted }: StartFormProps) {
  const { data, openDialog, toast } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const known = setup.candidate;
  const candidate = data.candidates.find((c) => c.id === applicationId);
  const job = data.jobs.find((j) => j.id === candidate?.jobId);
  const [plan, setPlan] = useState(() =>
    newPlan({
      joiningOn: known?.joining_on && known.joining_on >= today() ? known.joining_on : "",
      managerId: job?.managerId ?? NOBODY,
    }),
  );
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState(known?.contact_email ?? "");
  const [google, setGoogle] = useState(true);
  // the company address is made from the name. HR only writes it when none can be made from this one
  const suggested = useSuggestedAddress(known ? "" : name);
  const [written, setWritten] = useState("");
  const fromName = known ? (known.suggested_email ?? "").split("@")[0] : suggested.address;
  const byHand = known ? !known.suggested_email : suggested.none;
  const address = byHand ? written : fromName;
  const taken = useAddressCheck(byHand ? written : "", applicationId);

  const [templates, setTemplates] = useState(loaded);
  /** In the order they are filled in. */
  const [chosen, setChosen] = useState(() => loaded.filter((form) => form.is_default).map(asChosen));
  const made = useRef(0);

  const save = () => {
    if (!known && !(name.trim() && title.trim())) return setError("Fill in the name and the job title.");
    if (!email.trim()) return setError("Enter the private email.");
    if (!address.trim() || taken) return setError(taken || (byHand ? "Enter the company email." : "The company email is still being made. Try again."));
    if (!plan.joiningOn) return setError("Choose the joining date.");
    if (!isDay(plan.joiningOn)) return setError("Enter the joining date as dd/mm/yyyy.");
    if (!isDay(dueDay(plan)) || dueDay(plan) < today()) return setError("Choose until when the forms are needed.");
    if (!chosen.length) return setError("Add at least one form.");
    let result: JoinerResult;
    void submit(async () => {
      result = await startJoiner({
        ...planValues(plan),
        joining_on: plan.joiningOn,
        application_id: applicationId ?? null,
        contact_email: email.trim(),
        company_name: address.trim(),
        create_google: google,
        forms: chosen.map((form) => (form.isOwn ? { id: form.id, name: form.name, questions: form.questions } : { id: form.id! })),
        ...(known ? {} : { full_name: name.trim(), job_title: title.trim() }),
      });
      await onStarted();
    }, setup.practice ? undefined : "Onboarding started").then((saved) => {
      if (saved && result.would.length)
        openDialog(<WouldDialog title={`Onboarding of ${result.joiner.full_name} Started`} would={result.would} joinerId={result.joiner.id} />);
    });
  };
  const fill = () => {
    // a new person each time, because one address can only be used once
    const number = Math.floor(1000 + Math.random() * 9000);
    if (!known) {
      setName(name || `Test Person ${number}`);
      setTitle(title || "Test Associate");
    }
    setEmail(email || `test.person${number}@example.com`);
    setPlan({ ...plan, joiningOn: plan.joiningOn || addDays(today(), 21) });
    setError("");
  };

  if (editing) {
    const isNew = editing === "new";
    return (
      <FormEditor
        form={isNew ? undefined : editing}
        tick={isNew ? { label: "Save as a Template Too", checked: false } : undefined}
        saveLabel={isNew ? "Add Form" : "Save Changes"}
        onCancel={() => onEdit(null)}
        onSave={async ({ ticked, ...values }) => {
          const others = isNew ? chosen : chosen.filter((form) => form.key !== editing.key);
          if (others.some((form) => form.name.toLowerCase() === values.name.toLowerCase())) throw new ApiError("This person already has a form with this name.", 400);
          if (!isNew) setChosen((now) => now.map((form) => (form.key === editing.key ? { ...form, ...values, isOwn: true } : form)));
          else if (ticked) {
            const saved = await saveForm(null, { ...values, is_default: false });
            setTemplates((now) => [...now, saved]);
            setChosen((now) => [...now, asChosen(saved)]);
            toast(`${saved.name} saved as a template`);
          } else setChosen((now) => [...now, { ...values, key: `new-${(made.current += 1)}`, id: null, isOwn: true }]);
          onEdit(null);
        }}
      />
    );
  }

  const firstName = (known?.full_name ?? name).trim().split(" ")[0] || "this person";
  return (
    <DialogForm pinned submitLabel="Start Onboarding" error={error} busy={busy} onSubmit={save}>
      {setup.practice ? <FillButton onClick={fill} /> : null}
      <div className="jn-begin">
        <div>
          {known ? null : (
            <div className={TWO_COLUMNS}>
              <TextField label="Full Name" required value={name} onChange={setName} maxLength={200} />
              <TextField label="Job Title" required value={title} onChange={setTitle} maxLength={200} />
            </div>
          )}
          <TextField label="Private Email (for Sign-In Details)" required type="email" value={email} onChange={setEmail} maxLength={254} />
          {byHand ? (
            <AddressField value={written} onChange={setWritten} domain={setup.company_domain} error={taken} />
          ) : (
            <MadeAddress value={address} domain={setup.company_domain} />
          )}
          <label className="jn-hand">
            <input type="checkbox" checked={google} onChange={(event) => setGoogle(event.target.checked)} />
            <span>
              Create a Google account
              {google ? null : <small>You make it in the Google Admin console yourself.</small>}
            </span>
          </label>
          <hr />
          <PlanFields plan={plan} onChange={setPlan} teams={setup.teams} departmentId={job?.departmentId} />
        </div>
        <section aria-labelledby="forms-to-fill">
          <h3 id="forms-to-fill">Forms to Fill In</h3>
          {chosen.length ? (
            <ul>
              {chosen.map((form) => (
                <li key={form.key}>
                  <i aria-hidden>
                    <FileText />
                  </i>
                  <span>
                    <b>{form.name}</b>
                    <small>
                      {contents(form)}
                      {form.isOwn ? <em>Only for {firstName}</em> : null}
                    </small>
                  </span>
                  <IconButton label={`Edit ${form.name}`} icon={Pencil} onClick={() => onEdit(form)} />
                  <IconButton label={`Take ${form.name} out`} icon={X} onClick={() => setChosen((now) => now.filter(({ key }) => key !== form.key))} />
                </li>
              ))}
            </ul>
          ) : null}
          <MenuButton
            label="Add a Form"
            className="jn-form-add"
            items={[
              ...templates
                .filter(({ id }) => !chosen.some((form) => form.id === id))
                .map((form) => ({ label: form.name, onClick: () => setChosen((now) => [...now, asChosen(form)]) })),
              { label: "New Form…", onClick: () => onEdit("new") },
            ]}
          >
            <Plus className="size-4" />
            Add a Form
          </MenuButton>
          <DateField label="Needed By" required value={dueDay(plan)} onChange={(dueOn) => setPlan({ ...plan, dueOn })} min={today()} />
        </section>
      </div>
    </DialogForm>
  );
}

/** The free company address for a name that HR types, asked a moment after the last letter. none: no address can be made. */
function useSuggestedAddress(fullName: string) {
  const typed = fullName.trim();
  const [answer, setAnswer] = useState({ name: "", address: "" });
  useEffect(() => {
    if (!typed) return;
    let current = true;
    const timer = setTimeout(
      () =>
        void checkAddress({ full_name: typed }).then(
          ({ email }) => current && setAnswer({ name: typed, address: email?.split("@")[0] ?? "" }),
          () => current && setAnswer({ name: typed, address: "" }),
        ),
      350,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [typed]);
  // an address for an earlier spelling is not shown for this one
  const ready = !!typed && answer.name === typed;
  return { address: ready ? answer.address : "", none: ready && !answer.address };
}

/** The company address as it will be. It cannot be changed here. */
function MadeAddress({ value, domain }: { value: string; domain: string }) {
  return (
    <Field label="Company Email">
      {(id) => (
        <div className="jn-made">
          <Mail aria-hidden="true" />
          <input id={id} readOnly value={value ? `${value}@${domain}` : ""} placeholder="Made from the name" />
          <Lock aria-hidden="true" />
        </div>
      )}
    </Field>
  );
}

/** Why a company address cannot be used, or "". Asked a moment after the last letter. */
export function useAddressCheck(value: string, applicationId?: string | null, own = "") {
  const typed = value.trim().toLowerCase();
  const [answer, setAnswer] = useState({ name: "", problem: "" });
  useEffect(() => {
    if (!typed || typed === own) return;
    let current = true;
    const timer = setTimeout(
      () =>
        void checkAddress({ name: typed }, applicationId).then(
          ({ free }) => current && setAnswer({ name: typed, problem: free ? "" : "This address is or was already used." }),
          (problem: unknown) => current && setAnswer({ name: typed, problem: errorText(problem) }),
        ),
      350,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [typed, applicationId, own]);
  return answer.name === typed && typed !== own ? answer.problem : "";
}

export function AddressField({ value, onChange, domain, error }: { value: string; onChange: (value: string) => void; domain: string; error: string }) {
  return (
    <Field label="Company Email" required error={error || undefined}>
      {(id) => (
        <div className="jn-mail">
          <input id={id} className={inputClass(!!error)} value={value} maxLength={64} spellCheck={false} autoComplete="off" onChange={(event) => onChange(event.target.value)} />
          <span>@{domain}</span>
        </div>
      )}
    </Field>
  );
}
