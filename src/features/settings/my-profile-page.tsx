"use client";

import { Pencil } from "lucide-react";
import { useCallback, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { LoadState } from "@/shared/ui/load-state";
import { MyDocuments } from "@/features/onboarding/staff-documents";
import { BLOOD_GROUPS, RELATIONS } from "@/shared/config/options";
import { loadMyRecord, saveMyRecord, type Employee, type PersonalDetails } from "@/shared/api/people";
import { MEETING_NAMES } from "@/shared/api/recruitment";
import { FOCUS_RING } from "@/shared/ui/styles";
import { cn } from "@/shared/lib/cn";
import { formatDate, initials, toneOf, today } from "@/shared/lib/format";
import { isMobile, WRONG_MOBILE } from "@/shared/lib/phone";
import { PhoneInput } from "@/shared/ui/phone-field";
import { nameOf } from "@/shared/lib/people";
import type { MeetingProvider } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";

/** A person's own details. */
export function MyProfilePage() {
  return (
    <section role="main" className="pv-set">
      <h1>My Profile</h1>
      <p className="pv-lead mb-6!">How you appear to your team, and how to reach you.</p>
      <Profile />
    </section>
  );
}

interface CardProps {
  title: string;
  /** Set on cards that can be changed. Their fields only open after the pencil is pressed. */
  editing?: boolean;
  onEdit?: (editing: boolean) => void;
  children: ReactNode;
}

function Card({ title, editing = false, onEdit, children }: CardProps) {
  return (
    <section>
      <div className="pv-cardhead">
        <h2>{title}</h2>
        {!onEdit ? null : editing ? (
          <Button onClick={() => onEdit(false)}>Cancel</Button>
        ) : (
          <button type="button" className={cn("pv-pencil", FOCUS_RING)} aria-label={`Edit ${title.toLowerCase()}`} title="Edit" onClick={() => onEdit(true)}>
            <Pencil aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="pv-card">{children}</div>
    </section>
  );
}

interface RowProps {
  title: string;
  /** Keep the value on the same line on phones. */
  inline?: boolean;
  children: ReactNode;
}

function Row({ title, inline = false, children }: RowProps) {
  return (
    <div className={cn("pv-f", inline && "row")}>
      <b>{title}</b>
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
    <Card title="About You">
      <Row title="Initials" inline>
        <div>
          <div className="pv-ava pv-big" data-tone={toneOf(me.name)}>
            {initials(me.name)}
          </div>
        </div>
      </Row>
      <Row title="Name" inline>
        <div>{me.name}</div>
      </Row>
      <Row title="Company Email" inline>
        <div>{me.email}</div>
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
  emergency_contact_relation: e.emergency_contact_relation ?? "",
  emergency_contact_phone: e.emergency_contact_phone ?? "",
  blood_group: e.blood_group ?? "",
  wedding_date: e.wedding_date ?? "",
  provider: e.meeting_provider,
});

const INTERVIEWS: (keyof Draft)[] = ["provider"];
const NOTHING = { personal: false, interviews: false };

const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text);

/** Fields that are checked before saving. All of them may stay empty. */
const CHECKS: Partial<Record<keyof PersonalDetails, [isValid: (text: string) => boolean, message: string]>> = {
  phone: [isMobile, WRONG_MOBILE],
  personal_email: [isEmail, "Enter a valid email address."],
  emergency_contact_phone: [isMobile, WRONG_MOBILE],
};

function ProfileForm({ employee }: { employee: Employee }) {
  const { toast, reload } = useApp();
  const [saved, setSaved] = useState(() => toDraft(employee));
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(NOTHING);

  const set = (field: keyof Draft, value: string) => setDraft((d) => ({ ...d, [field]: value }));
  /** Opens the fields of a card, or closes them and drops what was typed there. */
  const edit = (card: keyof typeof NOTHING) => (open: boolean) => {
    setEditing((e) => ({ ...e, [card]: open }));
    if (open) return;
    const fields = (Object.keys(saved) as (keyof Draft)[]).filter((f) => INTERVIEWS.includes(f) === (card === "interviews"));
    setDraft((d) => ({ ...d, ...Object.fromEntries(fields.map((f) => [f, saved[f]])) }));
  };
  const errorOf = (field: keyof PersonalDetails) => {
    const [isValid, message] = CHECKS[field] ?? [];
    // what was saved long ago is only asked about when it is changed
    return draft[field] && draft[field] !== saved[field] && isValid && !isValid(draft[field].trim()) ? message : undefined;
  };

  const onSave = useCallback(
    async ({ provider, ...details }: Draft) => {
      try {
        const values = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, value.trim() || null]));
        const next = toDraft(await saveMyRecord(values as unknown as PersonalDetails, provider));
        setSaved(next);
        setDraft(next);
        setEditing(NOTHING);
        await reload();
      } catch (problem) {
        toast(errorText(problem), { kind: "error" });
        throw problem;
      }
    },
    [toast, reload],
  );
  const { state, save } = useDraft(saved, draft, onSave);

  const input = (field: keyof PersonalDetails, title: string, props: ComponentProps<"input"> = {}) => (
    <Row title={title} inline={!editing.personal}>
      {editing.personal ? (
        <div>
          <input
            aria-label={title}
            aria-invalid={errorOf(field) ? true : undefined}
            value={draft[field]}
            onChange={(e) => set(field, e.target.value)}
            {...props}
          />
          {errorOf(field) ? <p className="pv-err">{errorOf(field)}</p> : null}
        </div>
      ) : (
        <div>{!saved[field] ? "—" : props.type === "date" ? formatDate(saved[field]) : saved[field]}</div>
      )}
    </Row>
  );

  const mobile = (field: "phone" | "emergency_contact_phone", title: string) => (
    <Row title={title} inline={!editing.personal}>
      {editing.personal ? (
        <div>
          <PhoneInput aria-label={title} aria-invalid={errorOf(field) ? true : undefined} value={draft[field]} onChange={(value) => set(field, value)} />
          {errorOf(field) ? <p className="pv-err">{errorOf(field)}</p> : null}
        </div>
      ) : (
        <div>{saved[field] || "—"}</div>
      )}
    </Row>
  );

  return (
    <>
      <div className="pv-columns">
        <div>
          <Identity />
          <Card title="Work">
            <Row title="Job Title" inline>
              <div>{employee.job_title}</div>
            </Row>
            <Row title="Department" inline>
              <div>{employee.department_name ?? "—"}</div>
            </Row>
            <Row title="Team" inline>
              <div>{employee.team_name ?? "—"}</div>
            </Row>
            <Row title="Reports To" inline>
              <div>{employee.manager_id ? nameOf(employee.manager_id) : "—"}</div>
            </Row>
          </Card>
          <Card title="Interviews" editing={editing.interviews} onEdit={edit("interviews")}>
            <Row title="Where You Like to Meet" inline={!editing.interviews}>
              {editing.interviews ? (
                <select aria-label="Where you like to meet" value={draft.provider} onChange={(e) => set("provider", e.target.value)}>
                  {Object.entries(MEETING_NAMES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : (
                <div>{MEETING_NAMES[saved.provider]}</div>
              )}
            </Row>
          </Card>
        </div>
        <div>
          <Card title="Personal Details" editing={editing.personal} onEdit={edit("personal")}>
            {input("date_of_birth", "Date of birth", { type: "date", max: today() })}
            {input("wedding_date", "Wedding anniversary", { type: "date", max: today() })}
            <Row title="Blood Group" inline={!editing.personal}>
              {editing.personal ? (
                <select aria-label="Blood group" value={draft.blood_group} onChange={(e) => set("blood_group", e.target.value)}>
                  <option value="">Not set</option>
                  {BLOOD_GROUPS.map((group) => (
                    <option key={group}>{group}</option>
                  ))}
                </select>
              ) : (
                <div>{saved.blood_group || "—"}</div>
              )}
            </Row>
            {mobile("phone", "Phone")}
            {input("personal_email", "Personal email", { type: "email", autoComplete: "email" })}
            {input("address", "Home address", { autoComplete: "street-address" })}
            {input("emergency_contact_name", "Emergency contact")}
            <Row title="Relation With Them" inline={!editing.personal}>
              {editing.personal ? (
                <select aria-label="Relation with emergency contact" value={draft.emergency_contact_relation} onChange={(e) => set("emergency_contact_relation", e.target.value)}>
                  <option value="">Not set</option>
                  {RELATIONS.map((relation) => (
                    <option key={relation}>{relation}</option>
                  ))}
                </select>
              ) : (
                <div>{saved.emergency_contact_relation || "—"}</div>
              )}
            </Row>
            {mobile("emergency_contact_phone", "Emergency contact number")}
          </Card>
          <MyDocuments />
        </div>
      </div>
      <SaveBar
        state={state}
        invalid={(Object.keys(CHECKS) as (keyof PersonalDetails)[]).filter(errorOf).length}
        noun="field"
        onSave={save}
        onDiscard={() => {
          setDraft(saved);
          setEditing(NOTHING);
        }}
      />
    </>
  );
}
