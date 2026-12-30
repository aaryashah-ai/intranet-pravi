"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { DateField } from "@/shared/ui/date-field";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { PillGroup } from "@/shared/ui/pill-group";
import { SelectField } from "@/shared/ui/select";
import { chosen, NOBODY, orNobody, personOptions, TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import { mayGiveMore, mayManageRole, PERMISSION_NAMES, ROLE_NAMES, type Permission } from "@/shared/lib/access";
import {
  createAccount,
  createEmployee,
  deactivateAccount,
  loadAccount,
  loadEmployees,
  loadPermissions,
  loadTeams,
  updateAccount,
  updateEmployee,
  type AccountDetail,
  type Employee,
  type Team,
  type WorkDetails,
} from "@/shared/api/people";
import { addYears, isDay, yearsBetween } from "@/shared/lib/days";
import { isPhone, today } from "@/shared/lib/format";
import type { AccountRole } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { AccessDialog } from "./access-dialog";
import { AccessList } from "./access-list";
import { BloodGroupField } from "./blood-group";

const ALL = Object.keys(PERMISSION_NAMES) as Permission[];
/** Highest first. */
const ROLE_ORDER: AccountRole[] = ["super_admin", "admin", "hr", "employee"];
const MIN_AGE = 18;
const NOT_A_DATE = "Enter a real date as dd/mm/yyyy.";
type RoleAccess = Record<AccountRole, Permission[]>;

/** What each role comes with. The backend decides this and gives it on its own. */
async function loadRoleAccess() {
  const catalog = new Map((await loadPermissions()).map((p) => [p.key, p.default_roles]));
  const of = (role: AccountRole) => ALL.filter((p) => catalog.get(p)?.includes(role));
  return { employee: of("employee"), hr: of("hr"), admin: of("admin"), super_admin: of("super_admin") } satisfies RoleAccess;
}

/** Adds someone (no id), or changes one person's role, permissions and work details. */
export function PersonPage({ id }: { id?: string }) {
  const { value, error, reload } = useLoaded(id ?? "new", async () => {
    const [account, employees, teams, roleAccess] = await Promise.all([
      id ? loadAccount(id) : undefined,
      id ? loadEmployees() : [],
      loadTeams(),
      loadRoleAccess(),
    ]);
    return { account, employee: employees.find((e) => e.user_id === id), teams, roleAccess };
  });
  return (
    <div className="pv-form">
      <Link href="/people" className="pv-back">
        ← People
      </Link>
      {value ? (
        <>
          <h1>{value.account?.name ?? "Add a person"}</h1>
          <p className="mt-1 mb-5 text-[14px] text-(--soft)">{value.account?.email ?? "They sign in with the company email you add here."}</p>
          <PersonForm {...value} />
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
  roleAccess: RoleAccess;
}

function PersonForm({ account, employee, teams, roleAccess }: PersonFormProps) {
  const { data, me, openDialog, run, reload } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const router = useRouter();
  const saved = (account?.permissions ?? []) as Permission[];
  /** What this role can be given on top. Only HR logs calls, and that comes with the role. */
  const addable = (r: AccountRole) => ALL.filter((p) => p !== "calls.log" && !roleAccess[r].includes(p));
  const savedExtras = account ? addable(account.role).filter((p) => saved.includes(p)) : [];
  const isMe = account?.id === me.userId;
  // only a super admin changes a super admin
  const locked = !!account && !mayManageRole(me, account.role);

  const [name, setName] = useState(account?.name ?? "");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AccountRole>(account?.role ?? "employee");
  const [extras, setExtras] = useState<Permission[]>(savedExtras);
  const [jobTitle, setJobTitle] = useState(employee?.job_title ?? "");
  const [joinedOn, setJoinedOn] = useState(employee?.joined_on ?? today());
  const [leftOn, setLeftOn] = useState(employee?.left_on ?? "");
  const [teamId, setTeamId] = useState(employee?.team_id ?? NOBODY);
  const [managerId, setManagerId] = useState(employee?.manager_id ?? NOBODY);

  const [birthDate, setBirthDate] = useState(employee?.date_of_birth ?? "");
  const [bloodGroup, setBloodGroup] = useState(employee?.blood_group ?? "");
  const [contactName, setContactName] = useState(employee?.emergency_contact_name ?? "");
  const [contactPhone, setContactPhone] = useState(employee?.emergency_contact_phone ?? "");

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

  const roles = ROLE_ORDER.filter((r) => mayManageRole(me, r));
  const more = addable(role);
  // what the new role already comes with is no longer additional
  const shownExtras = extras.filter((p) => more.includes(p));
  const unsaved = more.filter((p) => extras.includes(p) !== savedExtras.includes(p));
  const missing = account?.role === role ? roleAccess[role].filter((p) => !saved.includes(p)) : [];
  const names = (powers: Permission[]) => powers.map((p) => PERMISSION_NAMES[p]).join(", ");

  const save = () => {
    if (!name.trim()) return setError("Add a name.");
    if (!account && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Add their company email.");
    if (!jobTitle.trim()) return setError("Add a job title.");
    if (joinedError) return setError(`Joined on: ${joinedError}`);
    if (leftError) return setError(`Last day: ${leftError}`);
    if (birthError) return setError(`Date of birth: ${birthError}`);
    if (contactPhone.trim() && !isPhone(contactPhone.trim())) return setError("Enter a valid emergency contact number.");
    const work: WorkDetails = {
      job_title: jobTitle.trim(),
      joined_on: joinedOn,
      team_id: chosen(teamId),
      manager_id: chosen(managerId),
      date_of_birth: birthDate || null,
      blood_group: bloodGroup || null,
      emergency_contact_name: contactName.trim() || null,
      emergency_contact_phone: contactPhone.trim() || null,
    };
    const permissions = Object.fromEntries(unsaved.map((p) => [p, extras.includes(p)]));
    void submit(async () => {
      if (!account) {
        await createAccount({
          email: email.trim(),
          name: name.trim(),
          role,
          permissions,
          employee: work,
        });
      } else {
        await updateAccount(account.id, {
          name: name.trim(),
          // nobody changes their own role or access
          ...(isMe ? {} : { role, ...(Object.keys(permissions).length ? { permissions } : {}) }),
        });
        if (employee) await updateEmployee(employee.id, { ...work, left_on: leftOn || null });
        else await createEmployee(account.id, work);
      }
      await reload();
      router.push("/people");
    }, account ? "Saved" : `${name.trim()} can sign in now`);
  };

  if (locked) return <p className="text-[14px]">Only a super admin can change this account.</p>;
  return (
    <form
      noValidate
      // the message is about what was there before. Clicks in the calendar arrive here too
      onInput={() => setError("")}
      onClick={() => setError("")}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) save();
      }}
    >
      <section>
        <h3>Work details</h3>
        <div className={TWO_COLUMNS}>
          <TextField label="Name" value={name} onChange={setName} />
          {account ? null : <TextField label="Company email" type="email" value={email} onChange={setEmail} />}
          <TextField label="Job title" value={jobTitle} onChange={setJobTitle} />
          <SelectField
            label="Team"
            value={teamId}
            onChange={setTeamId}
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
            options={[orNobody("Nobody"), ...personOptions(data.people.map((p) => p.id).filter((p) => p !== employee?.id))]}
          />
          <DateField label="Joined on" max={lastJoining} value={joinedOn} onChange={setJoinedOn} error={joinedError} />
          {employee ? (
            <DateField label="Last day (when they leave)" optional min={joined} value={leftOn} onChange={setLeftOn} error={leftError} />
          ) : null}
        </div>
      </section>

      <section>
        <h3>Birthday and emergency details</h3>
        <p>Optional. They can fill these in later on their own profile.</p>
        <div className={TWO_COLUMNS}>
          <DateField
            label="Date of birth"
            optional
            yearFirst
            max={lastBirthDate}
            opensOn={addYears(joined, -25)}
            value={birthDate}
            onChange={setBirthDate}
            error={birthError}
            hint={isDay(birthDate) ? `${yearsBetween(birthDate, today())} years old` : undefined}
          />
          <BloodGroupField value={bloodGroup} onChange={setBloodGroup} />
          <TextField label="Emergency contact name" value={contactName} onChange={setContactName} />
          <TextField label="Emergency contact number" type="tel" value={contactPhone} onChange={setContactPhone} />
        </div>
      </section>

      {isMe ? (
        <section>
          <h3>Role and access</h3>
          <p>Another super admin has to change your own role and access.</p>
        </section>
      ) : (
        <>
          <section>
            <h3>Role</h3>
            <p>The role decides what they can do.</p>
            <PillGroup
              label="Role"
              value={role}
              onChange={(value) => setRole(value as AccountRole)}
              options={roles.map((r) => ({ value: r, label: ROLE_NAMES[r] }))}
            />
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
                        role={role}
                        included={roleAccess[role]}
                        powers={more}
                        given={shownExtras}
                        onDone={setExtras}
                      />,
                    )
                  }
                >
                  {shownExtras.length ? "Change additional access" : "Give additional access"}
                </Button>
              ) : null}
            </h3>
            <p>Everyone can use their own profile and leave.</p>
            {roleAccess[role].length ? (
              <AccessList included label={`Included with ${ROLE_NAMES[role]}`} powers={roleAccess[role]} />
            ) : null}
            {shownExtras.length ? <AccessList label="Additional access" powers={shownExtras} /> : null}
            {unsaved.length ? (
              <p role="status" className="text-[13px] text-(--soft)">
                Changed. It applies when you {account ? "save" : "add this person"}.
              </p>
            ) : null}
          </section>
        </>
      )}

      {account?.is_active && !isMe ? (
        <section>
          <h3>Switch off this account</h3>
          <p>They are signed out and cannot come back in. Their records stay.</p>
          <div>
            <Button
              variant="danger"
              onClick={() =>
                openDialog(
                  <ConfirmDialog
                    title={`Switch off ${account.name}'s account?`}
                    note="They are signed out and cannot come back in. Their records stay. This cannot be undone here."
                    confirmLabel="Switch off"
                    onConfirm={() =>
                      void run(async () => {
                        await deactivateAccount(account.id);
                        await reload();
                        router.push("/people");
                      }, `${account.name} can no longer sign in`)
                    }
                  />,
                )
              }
            >
              Switch off
            </Button>
          </div>
        </section>
      ) : null}

      <div className="send">
        <p role="alert" className="text-(--st-danger)">
          {error}
        </p>
        <div>
          <Button onClick={() => router.push("/people")}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {account ? "Save" : "Add person"}
          </Button>
        </div>
      </div>
      {account && !account.is_active ? <p className="px-6 pb-4 text-[13px] text-(--soft)">This account is switched off.</p> : null}
    </form>
  );
}
