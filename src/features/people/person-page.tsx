"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { DateField } from "@/shared/ui/date-field";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { SelectField } from "@/shared/ui/select";
import { chosen, NOBODY, orNobody, personOptions, TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import { EmployeeDocuments } from "@/features/onboarding/staff-documents";
import { can, isSuperAdmin, mayGiveMore, mayGiveRole, mayManageRole, ROLE_NAMES, ROLE_NOTES, type Permission } from "@/shared/lib/access";
import {
  createAccount,
  createEmployee,
  deactivateAccount,
  loadAccount,
  loadAccounts,
  loadEmployees,
  loadPermissions,
  loadRoles,
  loadTeams,
  updateAccount,
  updateEmployee,
  type AccountDetail,
  type Employee,
  type LeaveGroup,
  type PermissionInfo,
  type Team,
  type WorkDetails,
} from "@/shared/api/people";
import { addYears, isDay, yearsBetween } from "@/shared/lib/days";
import { RELATIONS } from "@/shared/config/options";
import { companyEmailProblem, suggestedEmail } from "@/shared/lib/company-email";
import { today } from "@/shared/lib/format";
import { isMobile, WRONG_MOBILE } from "@/shared/lib/phone";
import { PhoneField } from "@/shared/ui/phone-field";
import type { AccountRole, Candidate } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";
import { AccessDialog } from "./access-dialog";
import { AccessSummary, unticked } from "./access-grid";
import { BloodGroupField } from "./blood-group";
import { RoleCards } from "./role-cards";

/** Highest first. */
const ROLE_ORDER: AccountRole[] = ["super_admin", "admin", "hr", "employee"];
/** Someone new is added in steps. Everyone else is on one page, because people usually change a single field. */
const STEPS = ["Work", "Personal", "Role and Access"];
/** Who the leave policy covers. Support functions and short internships are outside it. */
const LEAVE_GROUPS: { value: LeaveGroup; label: string }[] = [
  { value: "consultant", label: "Consultant" },
  { value: "support", label: "HR, Admin or Finance" },
  { value: "intern", label: "Intern, 3 months or more" },
  { value: "short_intern", label: "Intern, under 3 months" },
];
const MIN_AGE = 18;
const NOT_A_DATE = "Enter a real date as dd/mm/yyyy.";
/** A built-in role, or one a super admin created. People with a created role otherwise count as employees. */
export interface RoleChoice {
  /** The built-in role, or the id of the created one. */
  value: string;
  name: string;
  note: string;
  powers: Permission[];
  role: AccountRole;
  customId: string | null;
  /** How many accounts have it. For built-in roles only from loadRoleList. */
  people?: number;
}

/** Every role with what it comes with, highest first. The backend gives this access on its own. */
export async function loadRoleChoices(): Promise<RoleChoice[]> {
  const [permissions, created] = await Promise.all([loadPermissions(), loadRoles()]);
  const choices = ROLE_ORDER.map((role) => ({
    value: role as string,
    name: ROLE_NAMES[role],
    note: ROLE_NOTES[role],
    powers: permissions.filter((p) => p.default_roles.includes(role)).map((p) => p.key),
    role,
    customId: null as string | null,
  }));
  const own = created.map((r) => ({
    value: r.id,
    name: r.name,
    note: r.description,
    powers: permissions.filter((p) => r.permissions.includes(p.key)).map((p) => p.key),
    role: "employee" as const,
    customId: r.id,
    people: r.people,
  }));
  return [...choices.slice(0, -1), ...own, ...choices.slice(-1)];
}

/** The roles for Settings, where the number of people matters for built-in ones too. */
export async function loadRoleList() {
  const [choices, accounts] = await Promise.all([loadRoleChoices(), loadAccounts()]);
  return choices.map((c) => ({ ...c, people: c.people ?? accounts.filter((a) => a.role === c.role && !a.custom_role_id).length }));
}

/** Adds someone (no id), or changes one person's role, permissions and work details. */
export function PersonPage({ id, teamId, applicationId }: { id?: string; teamId?: string; applicationId?: string }) {
  const { data, me } = useApp();
  const joined = data.candidates.find((c) => c.id === applicationId && c.joinedAt && !c.hasEmployee);
  const { value, error, reload } = useLoaded(id ?? "new", async () => {
    const [account, employees, teams, choices, accounts, catalog] = await Promise.all([
      id ? loadAccount(id) : undefined,
      id ? loadEmployees() : [],
      loadTeams(),
      loadRoleChoices(),
      id ? [] : loadAccounts(),
      loadPermissions(),
    ]);
    return { account, employee: employees.find((e) => e.user_id === id), teams, choices, catalog, emails: accounts.map((a) => a.email.toLowerCase()) };
  });
  return (
    <div className="pv-form">
      <Link href="/people" className="pv-back">
        ← People
      </Link>
      {value ? (
        <>
          <h1>{value.account?.name ?? "Add a Person"}</h1>
          <p className="mt-1 mb-5 text-[14px] text-(--soft)">{value.account?.email ?? "They sign in with the company email you add here."}</p>
          {joined ? (
            <p className="mb-5 text-[14px]">
              Filled in from the application of <b>{joined.name}</b>. Check it, and the company email.
            </p>
          ) : null}
          <PersonForm {...value} joined={joined} newTeam={value.teams.find((t) => t.id === teamId && t.selectable)} />
          {value.employee && can(me, "onboarding.read") ? <EmployeeDocuments employeeId={value.employee.id} /> : null}
        </>
      ) : (
        <LoadState error={error} onRetry={reload} />
      )}
    </div>
  );
}

interface PersonFormProps {
  account?: AccountDetail;
  employee?: Employee;
  teams: Team[];
  choices: RoleChoice[];
  catalog: PermissionInfo[];
  /** Emails that already have an account. Only for someone new. */
  emails: string[];
  /** The team someone new is added to, when they are added from there. */
  newTeam?: Team;
  /** The candidate who joined and becomes this employee. */
  joined?: Candidate;
}

function PersonForm({ account, employee, teams, choices, catalog, emails, newTeam, joined: candidate }: PersonFormProps) {
  const { data, me, openDialog, run, reload } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const router = useRouter();
  const saved = (account?.permissions ?? []) as Permission[];
  const every = catalog.map((p) => p.key);
  /** What this role can be given on top. Only HR logs calls, and that comes with the role. */
  const addable = (r: RoleChoice) => every.filter((p) => p !== "calls.create" && !r.powers.includes(p));
  const choiceOf = (value: string) => choices.find((c) => c.value === value) ?? choices[choices.length - 1];
  const savedRole = account?.custom_role_id ?? account?.role ?? "employee";
  const savedExtras = account ? addable(choiceOf(savedRole)).filter((p) => saved.includes(p)) : [];
  const isMe = account?.id === me.userId;
  // only a super admin changes a super admin
  const locked = !!account && !mayManageRole(me, account.role);
  // what this person may do to somebody who has an account already. Someone new is added in full
  const mayEdit = !account || can(me, "people.update");
  const mayEnd = can(me, "people.delete");
  const mayRole = can(me, "user_roles.update");
  const hidden = !!employee?.private_hidden;
  const mayPrivate = !account || can(me, "personal_details.update");

  const [name, setName] = useState(account?.name ?? candidate?.name ?? "");
  /** null until somebody writes in the box: until then it follows the name. */
  const [writtenEmail, setEmail] = useState<string | null>(null);
  const email = writtenEmail ?? (account ? "" : suggestedEmail(name, me.company_domain, emails));
  const [role, setRole] = useState(savedRole);
  const choice = choiceOf(role);
  const [extras, setExtras] = useState<Permission[]>(savedExtras);
  const [jobTitle, setJobTitle] = useState(employee?.job_title ?? candidate?.jobTitle ?? "");
  const [joinedOn, setJoinedOn] = useState(employee?.joined_on ?? candidate?.joiningOn ?? today());
  const [leftOn, setLeftOn] = useState(employee?.left_on ?? "");
  const [leaveGroup, setLeaveGroup] = useState<string>(employee?.leave_group ?? "consultant");
  const [teamId, setTeamId] = useState(employee?.team_id ?? newTeam?.id ?? NOBODY);
  const [managerId, setManagerId] = useState(employee?.manager_id ?? newTeam?.manager_id ?? NOBODY);

  const [birthDate, setBirthDate] = useState(employee?.date_of_birth ?? "");
  const [weddingDate, setWeddingDate] = useState(employee?.wedding_date ?? "");
  const [bloodGroup, setBloodGroup] = useState(employee?.blood_group ?? "");
  const [contactName, setContactName] = useState(employee?.emergency_contact_name ?? "");
  const [relation, setRelation] = useState(employee?.emergency_contact_relation ?? "");
  const [contactPhone, setContactPhone] = useState(employee?.emergency_contact_phone ?? "");
  // somebody new is added with all of these. Without the right to write them nobody could be added if they were asked for
  const needed = !account && can(me, "personal_details.update");
  const missingWhen = (value: string, message: string) => (needed && !value.trim() ? message : "");

  const joined = isDay(joinedOn) ? joinedOn : today();
  const lastJoining = addYears(today(), 1);
  const lastBirthDate = addYears(joined, -MIN_AGE);
  const joinedError = !isDay(joinedOn)
    ? joinedOn ? NOT_A_DATE : "Add the day they joined."
    : joinedOn > lastJoining ? "This is more than a year from now." : "";
  const leftError = !leftOn ? "" : !isDay(leftOn) ? NOT_A_DATE : leftOn < joined ? "The last day must be on or after the day they joined." : "";
  const birthError = !birthDate
    ? ""
    : !isDay(birthDate)
      ? NOT_A_DATE
      : birthDate >= today()
        ? "The date of birth must be in the past."
        : birthDate > lastBirthDate
          ? `They must be at least ${MIN_AGE} on the day they join.`
          : "";
  const weddingError = !weddingDate
    ? ""
    : !isDay(weddingDate)
      ? NOT_A_DATE
      : weddingDate > today()
        ? "The wedding date cannot be in the future."
        : isDay(birthDate) && weddingDate <= birthDate
          ? "The wedding must be after the date of birth."
          : "";

  // only a super admin gives or takes away a created role
  const fixedRole = !!account?.custom_role_id && !isSuperAdmin(me);
  const roles = choices.filter((c) => c.value === savedRole || (c.customId ? isSuperAdmin(me) : mayGiveRole(me, c.role)));
  const more = addable(choice);
  // what the new role already comes with is no longer additional
  const shownExtras = unticked(extras.filter((p) => more.includes(p)), [], catalog, choice.powers);
  const unsaved = more.filter((p) => shownExtras.includes(p) !== savedExtras.includes(p));
  const missing = account && savedRole === role ? choice.powers.filter((p) => !saved.includes(p)) : [];
  const names = (powers: Permission[]) =>
    catalog.filter((p) => powers.includes(p.key)).map((p) => `${p.area_name}: ${p.action === "read" ? "see" : p.action === "create" ? "add" : p.action === "update" ? "change" : "remove"}`).join(", ");

  /** Everyone in a team stands under someone. The backend chooses when this form does not. */
  const team = teams.find((t) => t.id === teamId);
  const standIn =
    !team || choice.role === "super_admin" ? "Nobody" : team.manager_id && team.manager_id !== employee?.id ? "The team's manager" : "A super admin";

  const [step, setStep] = useState(0);
  /** Steps that were sent on. Only then is an empty field wrong. */
  const [checked, setChecked] = useState<number[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const mail = email.trim().toLowerCase();
  const problems = [
    {
      name: name.trim() ? "" : "Add a name.",
      email: account
        ? ""
        : !mail
          ? "Add their company email."
          : companyEmailProblem(mail, me.company_domain) ||
            (emails.includes(mail) ? "Someone already has an account with this email." : ""),
      jobTitle: jobTitle.trim() ? "" : "Add a job title.",
      joined: joinedError,
      left: leftError,
    },
    {
      birth: birthError || missingWhen(birthDate, "Add their date of birth."),
      wedding: weddingError,
      blood: missingWhen(bloodGroup, "Choose their blood group."),
      contact: missingWhen(contactName, "Add a name."),
      relation: missingWhen(relation, "Choose the relation."),
      // a number that was saved long ago is only asked about when it is changed
      phone:
        contactPhone && contactPhone !== (employee?.emergency_contact_phone ?? "") && !isMobile(contactPhone)
          ? WRONG_MOBILE
          : missingWhen(contactPhone, "Add their number."),
    },
    {},
  ] as const;
  const isWrong = (at: number) => Object.values(problems[at]).some(Boolean);
  const shown = (at: number, problem: string) => (checked.includes(at) ? problem : "");
  const showFirstProblem = () =>
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());

  const last = !!account || step === STEPS.length - 1;
  const isOn = (at: number) => !!account || step === at;
  /** Opens a step and puts the reader at its start. */
  const go = (to: number) => {
    setError("");
    setStep(to);
    moved.current = true;
  };
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    form.current?.querySelector<HTMLElement>("h3")?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  const next = () => {
    const now = account ? [0, 1] : [step];
    setChecked([...checked, ...now]);
    if (now.some(isWrong)) {
      setError("Check the marked fields.");
      return showFirstProblem();
    }
    if (last) save();
    else go(step + 1);
  };

  const save = () => {
    const work: WorkDetails = {
      job_title: jobTitle.trim(),
      joined_on: joinedOn,
      leave_group: leaveGroup as LeaveGroup,
      team_id: chosen(teamId),
      manager_id: chosen(managerId),
      date_of_birth: birthDate || null,
      wedding_date: weddingDate || null,
      blood_group: bloodGroup || null,
      emergency_contact_name: contactName.trim() || null,
      emergency_contact_relation: relation || null,
      emergency_contact_phone: contactPhone.trim() || null,
    };
    const permissions = Object.fromEntries(unsaved.map((p) => [p, shownExtras.includes(p)]));
    void submit(async () => {
      if (!account) {
        await createAccount({
          email: email.trim(),
          name: name.trim(),
          role: choice.role,
          custom_role_id: choice.customId,
          permissions,
          // a number from before the rule is left out, and they add theirs on their profile
          employee: { ...work, ...(candidate && { phone: isMobile(candidate.phone ?? "") ? candidate.phone : null, personal_email: candidate.email }) },
          application_id: candidate?.id ?? null,
        }).catch((problem) => {
          // the backend also checks the email, which is on the first step
          if (/email/i.test(errorText(problem))) setStep(0);
          throw problem;
        });
      } else {
        const changes = {
          ...(name.trim() !== account.name && { name: name.trim() }),
          // nobody changes their own role or access, and giving a role has its own permission
          ...(isMe || !mayRole ? {} : { role: choice.role, custom_role_id: choice.customId, ...(Object.keys(permissions).length ? { permissions } : {}) }),
        };
        if (Object.keys(changes).length) await updateAccount(account.id, changes);
        // private details that came empty must not be saved back
        const kept = hidden
          ? { job_title: work.job_title, joined_on: work.joined_on, leave_group: work.leave_group, team_id: work.team_id, manager_id: work.manager_id }
          : work;
        if (employee) {
          if (mayEdit || mayEnd || mayPrivate) await updateEmployee(employee.id, { ...kept, left_on: leftOn || null });
        } else if (can(me, "people.create")) await createEmployee(account.id, mayPrivate ? work : kept);
      }
      await reload();
      router.push("/people");
    }, account ? "Saved" : `${name.trim()} can sign in now`);
  };

  if (locked) return <p className="text-[14px]">Only a super admin can change this account.</p>;
  return (
    <>
    {account ? null : (
      <nav className="pp-steps" aria-label="Steps">
        {STEPS.map((label, at) => (
          <button
            key={label}
            type="button"
            className={at < step ? "done" : undefined}
            aria-current={at === step ? "step" : undefined}
            disabled={at > step}
            onClick={() => go(at)}
          >
            {at + 1}. {label}
          </button>
        ))}
      </nav>
    )}
    <form
      ref={form}
      noValidate
      // the message is about what was there before. Clicks in the calendar arrive here too
      onInput={() => setError("")}
      onClick={() => setError("")}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) next();
      }}
    >
      {isOn(0) ? (
      <section>
        <h3 tabIndex={-1}>Work Details</h3>
        <fieldset className="contents" disabled={!mayEdit}>
        <div className={TWO_COLUMNS}>
          <TextField
            label="Name"
            required
            value={name}
            onChange={(value) => {
              setName(value);
              // a box that was emptied is filled from the name again
              if (writtenEmail === "") setEmail(null);
            }}
            error={shown(0, problems[0].name)}
          />
          {account ? null : (
            <TextField label="Company email" required type="email" value={email} onChange={setEmail} error={shown(0, problems[0].email)} />
          )}
          <TextField label="Job title" required value={jobTitle} onChange={setJobTitle} error={shown(0, problems[0].jobTitle)} />
          <SelectField
            label="Team"
            value={teamId}
            onChange={(id) => {
              setTeamId(id);
              const lead = teams.find((t) => t.id === id)?.manager_id;
              if (lead && lead !== employee?.id) setManagerId(lead);
            }}
            options={[
              orNobody("Not set"),
              ...teams.filter((t) => t.selectable || t.id === employee?.team_id).map((t) => ({ value: t.id, label: t.name })),
            ]}
          />
          <SelectField
            label="Reports to"
            hint="Approves their leave."
            value={managerId}
            onChange={setManagerId}
            options={[orNobody(standIn), ...personOptions(data.people.map((p) => p.id).filter((p) => p !== employee?.id))]}
          />
          <DateField label="Joined on" required max={lastJoining} value={joinedOn} onChange={setJoinedOn} error={joinedError} />
          {/* someone else says whether the policy covers them */}
          <fieldset className="contents" disabled={isMe && !isSuperAdmin(me)}>
            <SelectField label="Works as" required value={leaveGroup} onChange={setLeaveGroup} options={LEAVE_GROUPS} />
          </fieldset>
          {employee ? (
            <fieldset className="contents" disabled={!mayEnd}>
              <DateField label="Last day (when they leave)" optional min={joined} value={leftOn} onChange={setLeftOn} error={leftError} />
            </fieldset>
          ) : null}
        </div>
        </fieldset>
      </section>
      ) : null}

      {isOn(1) && !hidden ? (
      <section>
        <h3 tabIndex={-1}>Birthday and Emergency Details</h3>
        {account ? <p>They can fill these in later on their own profile.</p> : null}
        <fieldset className="contents" disabled={!mayPrivate}>
        <div className={TWO_COLUMNS}>
          <DateField
            label="Date of birth"
            optional={!needed}
            required={needed}
            yearFirst
            max={lastBirthDate}
            opensOn={addYears(joined, -25)}
            value={birthDate}
            onChange={setBirthDate}
            error={birthError || shown(1, problems[1].birth)}
            insist={checked.includes(1)}
            hint={isDay(birthDate) ? `${yearsBetween(birthDate, today())} years old` : undefined}
          />
          <DateField
            label="Wedding date"
            optional
            yearFirst
            max={today()}
            opensOn={addYears(today(), -5)}
            value={weddingDate}
            onChange={setWeddingDate}
            error={weddingError}
            hint="A day off when it is a working day. Colleagues see the day, never the year."
          />
          <BloodGroupField value={bloodGroup} onChange={setBloodGroup} required={needed} error={shown(1, problems[1].blood)} />
          <TextField label="Emergency contact name" required={needed} value={contactName} onChange={setContactName} error={shown(1, problems[1].contact)} />
          <SelectField
            label="Relation with emergency contact"
            required={needed}
            value={relation}
            onChange={setRelation}
            options={[{ value: "", label: "Choose" }, ...RELATIONS.map((r) => ({ value: r, label: r }))]}
            error={shown(1, problems[1].relation)}
          />
          <PhoneField label="Emergency contact number" required={needed} value={contactPhone} onChange={setContactPhone} error={shown(1, problems[1].phone)} />
        </div>
        </fieldset>
      </section>
      ) : null}

      {!isOn(2) ? null : isMe ? (
        <section>
          <h3>Role and Access</h3>
          <p>Another super admin has to change your own role and access.</p>
        </section>
      ) : (
        <>
          <section>
            <h3 tabIndex={-1}>Role</h3>
            <p>The role decides what {account ? "they" : name.trim()} can do.</p>
            {fixedRole || (account && !mayRole) ? (
              <p>
                <b>{choice.name}</b>
                {fixedRole ? ". Only a super admin can change this role." : ""}
              </p>
            ) : (
              <RoleCards value={role} onChange={setRole} options={roles} />
            )}
            {missing.length ? (
              <p className="text-[13.5px]">They do not have all of it yet. Saving also gives them: {names(missing)}.</p>
            ) : null}
          </section>
          <section>
            <h3>
              Access
              {mayGiveMore(me) && more.length ? (
                <Button
                  aria-haspopup="dialog"
                  onClick={() =>
                    openDialog(
                      <AccessDialog
                        name={name.trim()}
                        role={choice.name}
                        catalog={catalog}
                        included={choice.powers}
                        given={shownExtras}
                        onDone={setExtras}
                      />,
                    )
                  }
                >
                  {shownExtras.length ? "Change Additional Access" : "Give Additional Access"}
                </Button>
              ) : null}
            </h3>
            <AccessSummary included catalog={catalog} label={`Included with ${choice.name}`} powers={choice.powers} />
            {shownExtras.length ? <AccessSummary catalog={catalog} label="Additional access" powers={shownExtras} /> : null}
            {unsaved.length ? (
              <p role="status" className="text-[13px] text-(--soft)">
                Changed. It applies when you {account ? "save" : "add this person"}.
              </p>
            ) : null}
          </section>
        </>
      )}

      {account?.is_active && !isMe && mayEnd ? (
        <section>
          <h3>Switch Off This Account</h3>
          <p>They are signed out and cannot come back in. Their records stay.</p>
          <div>
            <Button
              variant="danger"
              onClick={() =>
                openDialog(
                  <ConfirmDialog
                    title={`Switch Off ${account.name}'s Account?`}
                    note="They are signed out and cannot come back in. Their records stay. This cannot be undone here."
                    confirmLabel="Switch Off"
                    onConfirm={() =>
                      run(async () => {
                        await deactivateAccount(account.id);
                        await reload();
                        router.push("/people");
                      }, `${account.name} can no longer sign in`, "Switching off the account…")
                    }
                  />,
                )
              }
            >
              Switch Off
            </Button>
          </div>
        </section>
      ) : null}

      <div className="send">
        <p role="alert" className="text-(--st-danger)">
          {error}
        </p>
        <div>
          {account || !step ? <Button onClick={() => router.push("/people")}>Cancel</Button> : <Button onClick={() => go(step - 1)}>Back</Button>}
          {!account || mayEdit || mayEnd || mayRole || (mayPrivate && !hidden) ? (
            <Button type="submit" variant="primary" busy={busy}>
              {account ? "Save" : last ? "Add Person" : `Next: ${STEPS[step + 1]}`}
            </Button>
          ) : null}
        </div>
      </div>
      {account && !account.is_active ? <p className="px-6 pb-4 text-[13px] text-(--soft)">This account is switched off.</p> : null}
    </form>
    </>
  );
}
