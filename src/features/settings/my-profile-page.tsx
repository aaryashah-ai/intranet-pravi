"use client";

import { useCallback, useState, type ComponentProps, type ReactNode } from "react";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { LoadState } from "@/shared/ui/load-state";
import { BLOOD_GROUPS } from "@/shared/config/options";
import { loadMyRecord, saveMyRecord, type Employee, type PersonalDetails } from "@/shared/api/people";
import { MEETING_NAMES } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { initials, isPhone, toneOf, today } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import type { MeetingProvider } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";

/** A person's own details. */
export function MyProfilePage() {
  return (
    <section role="main" className="pv-set">
      <h1>My profile</h1>
      <p className="pv-lead mb-6!">How you appear to your team, and how to reach you.</p>
      <Profile />
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="pv-card">{children}</div>
    </section>
  );
}

interface RowProps {
  title: string;
  help?: string;
  /** Keep the value on the same line on phones. */
  inline?: boolean;
  children: ReactNode;
}

function Row({ title, help, inline = false, children }: RowProps) {
  return (
    <div className={cn("pv-f", inline && "row")}>
      <div>
        <b>{title}</b>
        {help ? <small>{help}</small> : null}
      </div>
      {children}
    </div>
  );
}

function Profile() {
  const { value: record, error, reload } = useLoaded("me", async () => ({ employee: await loadMyRecord() }));
  if (!record) return <LoadState error={error} onRetry={reload} />;
  if (!record.employee) {
    return (
      <div className="pv-columns">
        <Identity />
        <p className="text-[14px]">Your account has no employee record yet, so there are no details to fill in. HR adds it under IAM Permissions.</p>
      </div>
    );
  }
  return <ProfileForm employee={record.employee} />;
}

function Identity() {
  const { me } = useApp();
  return (
    <Card title="About you">
      <Row title="Initials" help="Taken from your name. No photo needed.">
        <div>
          <div className="pv-ava pv-big" data-tone={toneOf(me.name)}>
            {initials(me.name)}
          </div>
        </div>
      </Row>
      <Row title="Name" help="Shown across the intranet.">
        <input readOnly value={me.name} aria-label="Name" />
      </Row>
      <Row title="Company email" help="Used to sign in.">
        <input readOnly value={me.email} aria-label="Company email" />
      </Row>
    </Card>
  );
}

type Draft = Record<keyof PersonalDetails, string> & { provider: MeetingProvider };

const toDraft = (e: Employee): Draft => ({
  phone: e.phone ?? "",
  personal_email: e.personal_email ?? "",
  date_of_birth: e.date_of_birth ?? "",
  address: e.address ?? "",
  emergency_contact_name: e.emergency_contact_name ?? "",
  emergency_contact_phone: e.emergency_contact_phone ?? "",
  blood_group: e.blood_group ?? "",
  wedding_date: e.wedding_date ?? "",
  provider: e.meeting_provider,
});

const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text);

/** Fields that are checked before saving. All of them may stay empty. */
const CHECKS: Partial<Record<keyof PersonalDetails, [isValid: (text: string) => boolean, message: string]>> = {
  phone: [isPhone, "Enter a valid phone number."],
  personal_email: [isEmail, "Enter a valid email address."],
  emergency_contact_phone: [isPhone, "Enter a valid phone number."],
};

function ProfileForm({ employee }: { employee: Employee }) {
  const { toast, reload } = useApp();
  const [saved, setSaved] = useState(() => toDraft(employee));
  const [draft, setDraft] = useState(saved);

  const set = (field: keyof Draft, value: string) => setDraft((d) => ({ ...d, [field]: value }));
  const errorOf = (field: keyof PersonalDetails) => {
    const [isValid, message] = CHECKS[field] ?? [];
    return draft[field] && isValid && !isValid(draft[field].trim()) ? message : undefined;
  };

  const onSave = useCallback(
    async ({ provider, ...details }: Draft) => {
      try {
        const values = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, value.trim() || null]));
        const next = toDraft(await saveMyRecord(values as unknown as PersonalDetails, provider));
        setSaved(next);
        setDraft(next);
        await reload();
      } catch (problem) {
        toast(errorText(problem), { durationMs: 7000 });
        throw problem;
      }
    },
    [toast, reload],
  );
  const { state, save } = useDraft(saved, draft, onSave);

  const input = (field: keyof PersonalDetails, label: string, props: ComponentProps<"input"> = {}) => (
    <div>
      <input
        aria-label={label}
        aria-invalid={errorOf(field) ? true : undefined}
        value={draft[field]}
        onChange={(e) => set(field, e.target.value)}
        {...props}
      />
      {errorOf(field) ? <p className="pv-err">{errorOf(field)}</p> : null}
    </div>
  );

  return (
    <>
      <div className="pv-columns">
        <div>
          <Identity />
          <Card title="Work">
            <Row title="Job title" inline>
              <div>{employee.job_title}</div>
            </Row>
            <Row title="Department" inline>
              <div>{employee.department_name ?? "—"}</div>
            </Row>
            <Row title="Team" inline>
              <div>{employee.team_name ?? "—"}</div>
            </Row>
            <Row title="Reports to" inline>
              <div>{employee.manager_id ? nameOf(employee.manager_id) : "—"}</div>
            </Row>
          </Card>
          <Card title="Interviews">
            <Row title="Where you like to meet" help="Used when an interview is scheduled with you.">
              <select aria-label="Interview default" value={draft.provider} onChange={(e) => set("provider", e.target.value)}>
                {Object.entries(MEETING_NAMES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Row>
          </Card>
        </div>
        <div>
          <Card title="Personal details">
            <Row title="Date of birth">{input("date_of_birth", "Date of birth", { type: "date", max: today() })}</Row>
            <Row title="Wedding anniversary" help="Optional. Colleagues see the day on the dashboard, never the year.">
              {input("wedding_date", "Wedding date", { type: "date", max: today() })}
            </Row>
            <Row title="Blood group" help="Useful in an emergency.">
              <select aria-label="Blood group" value={draft.blood_group} onChange={(e) => set("blood_group", e.target.value)}>
                <option value="">Not set</option>
                {BLOOD_GROUPS.map((group) => (
                  <option key={group}>{group}</option>
                ))}
              </select>
            </Row>
            <Row title="Phone" help="Your personal contact number.">
              {input("phone", "Phone", { type: "tel", autoComplete: "tel" })}
            </Row>
            <Row title="Personal email" help="A non-company address.">
              {input("personal_email", "Personal email", { type: "email", autoComplete: "email" })}
            </Row>
            <Row title="Home address">{input("address", "Home address", { autoComplete: "street-address" })}</Row>
            <Row title="Emergency contact" help="Whom to call.">
              {input("emergency_contact_name", "Emergency contact name")}
            </Row>
            <Row title="Their number">{input("emergency_contact_phone", "Emergency contact number", { type: "tel" })}</Row>
          </Card>
          <p className="text-[13px] text-foreground/55">Only you and the people who manage accounts can see your personal details. The leave policy decides whether your birthday and wedding anniversary are days off. Only you, your manager and HR see those days in the leave calendar, without the year.</p>
        </div>
      </div>
      <SaveBar
        state={state}
        invalid={(Object.keys(CHECKS) as (keyof PersonalDetails)[]).filter(errorOf).length}
        noun="field"
        onSave={save}
        onDiscard={() => setDraft(saved)}
      />
    </>
  );
}
