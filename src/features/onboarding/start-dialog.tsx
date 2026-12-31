"use client";

import { useEffect, useState } from "react";
import { TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import { checkAddress, loadOnboardingSetup, startJoiner, type JoinerResult, type OnboardingSetup } from "@/shared/api/onboarding";
import { isDay } from "@/shared/lib/days";
import { addDays, today } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { Field, inputClass, TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { dueDay, newPlan, PlanFields, planValues } from "./plan-fields";
import { FillButton, WouldDialog } from "./practice";

interface StartDialogProps {
  /** Somebody who accepted an offer. Without it, HR types who it is. */
  applicationId?: string;
  name?: string;
  onStarted: () => unknown;
}

/** The company account first: with it the new joiner signs in and fills in the two forms. */
export function StartDialog({ applicationId, name, onStarted }: StartDialogProps) {
  const { value: setup, error, reload } = useLoaded(`onboarding-${applicationId ?? "new"}`, () => loadOnboardingSetup(applicationId));
  return (
    <Dialog title={name ? `Start onboarding: ${name}` : "Add a new joiner"} note={setup?.candidate?.job_title}>
      {setup ? <StartForm applicationId={applicationId} setup={setup} onStarted={onStarted} /> : <LoadState error={error} onRetry={reload} />}
    </Dialog>
  );
}

function StartForm({ applicationId, setup, onStarted }: { applicationId?: string; setup: OnboardingSetup; onStarted: () => unknown }) {
  const { data, openDialog } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const known = setup.candidate;
  const candidate = data.candidates.find((c) => c.id === applicationId);
  const job = data.jobs.find((j) => j.id === candidate?.jobId);
  const [plan, setPlan] = useState(() =>
    newPlan({
      joiningOn: known?.joining_on && known.joining_on >= today() ? known.joining_on : "",
      managerId: job?.managerId ?? undefined,
      experienced: (candidate?.experience ?? 0) >= 1,
    }),
  );
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState(known?.contact_email ?? "");
  const [google, setGoogle] = useState(true);
  const [address, setAddress] = useState((known?.suggested_email ?? "").split("@")[0]);
  const taken = useAddressCheck(address, applicationId);

  /** Fills in the company address, unless HR has typed one. */
  const suggest = async (fullName: string) => {
    if (address || !fullName.trim()) return;
    const found = await checkAddress({ full_name: fullName.trim() }).catch(() => null);
    if (found?.email) setAddress((now) => now || found.email!.split("@")[0]);
  };
  const save = () => {
    if (!known && !(name.trim() && title.trim())) return setError("Fill in the name and the job title.");
    if (!email.trim()) return setError("Enter the private email.");
    if (!address.trim() || taken) return setError(taken || "Enter the company email.");
    if (plan.joiningOn && !isDay(plan.joiningOn)) return setError("Enter the joining date as dd/mm/yyyy.");
    if (!isDay(dueDay(plan)) || dueDay(plan) < today()) return setError("Choose until when the forms are needed.");
    let result: JoinerResult;
    void submit(async () => {
      result = await startJoiner({
        ...planValues(plan),
        joining_on: plan.joiningOn || null,
        application_id: applicationId ?? null,
        contact_email: email.trim(),
        company_name: address.trim(),
        create_google: google,
        ...(known ? {} : { full_name: name.trim(), job_title: title.trim() }),
      });
      await onStarted();
    }, setup.practice ? undefined : "Onboarding started").then((saved) => {
      if (saved && result.would.length)
        openDialog(<WouldDialog title={`Onboarding of ${result.joiner.full_name} started`} would={result.would} joinerId={result.joiner.id} />);
    });
  };
  const fill = () => {
    // a new person each time, because one address can only be used once
    const number = Math.floor(1000 + Math.random() * 9000);
    if (!known) {
      setName(name || `Test Person ${number}`);
      setTitle(title || "Test Associate");
      setAddress(address || `test.person${number}`);
    }
    setEmail(email || `test.person${number}@example.com`);
    setPlan({ ...plan, joiningOn: plan.joiningOn || addDays(today(), 21) });
    setError("");
  };
  return (
    <DialogForm submitLabel="Start onboarding" error={error} busy={busy} onSubmit={save}>
      {setup.practice ? <FillButton onClick={fill} /> : null}
      {known ? null : (
        <div className={TWO_COLUMNS} onBlur={() => void suggest(name)}>
          <TextField label="Full name" value={name} onChange={setName} maxLength={200} />
          <TextField label="Job title" value={title} onChange={setTitle} maxLength={200} />
        </div>
      )}
      <TextField label="Private email, for the sign-in details" type="email" value={email} onChange={setEmail} maxLength={254} />
      <div className="jn-google" data-on={google || undefined}>
        <label>
          <input type="checkbox" checked={google} onChange={(event) => setGoogle(event.target.checked)} />
          <span>
            <b>Create a Google account</b>
            {google ? "They sign in with it and fill in the forms." : "You make this account in the Google Admin console yourself."}
          </span>
        </label>
        <AddressField value={address} onChange={setAddress} domain={setup.company_domain} error={taken} />
      </div>
      <PlanFields plan={plan} onChange={setPlan} teams={setup.teams} departmentId={job?.departmentId} />
    </DialogForm>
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
    <Field label="Company email" error={error || undefined}>
      {(id) => (
        <div className="jn-mail">
          <input id={id} className={inputClass(!!error)} value={value} maxLength={64} spellCheck={false} autoComplete="off" onChange={(event) => onChange(event.target.value)} />
          <span>@{domain}</span>
        </div>
      )}
    </Field>
  );
}
