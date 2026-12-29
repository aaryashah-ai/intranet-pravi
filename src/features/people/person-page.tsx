"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { SelectField } from "@/shared/ui/select";
import { Tick } from "@/shared/ui/tick";
import { chosen, NOBODY, orNobody, personOptions, TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import { mayGive, mayManageRole, PERMISSION_GROUPS, PERMISSION_NAMES, ROLE_NAMES, type Permission } from "@/shared/lib/access";
import {
  createAccount,
  createEmployee,
  deactivateAccount,
  loadAccount,
  loadEmployees,
  loadTeams,
  updateAccount,
  updateEmployee,
  type AccountDetail,
  type Employee,
  type Team,
  type WorkDetails,
} from "@/shared/api/people";
import { BLOOD_GROUPS } from "@/shared/config/options";
import { isPhone, today } from "@/shared/lib/format";
import type { AccountRole } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

/** What each role starts with. The backend gives these on its own when an account is created. */
const STARTS_WITH: Record<AccountRole, Permission[]> = {
  employee: [],
  hr: [
    "jobs.manage", "candidates.manage", "reviews.assign", "interviews.schedule", "calls.log", "pay.view",
    "feedback.confidential", "forms.edit", "leave.manage", "people.manage", "departments.manage",
  ],
  admin: [
    "jobs.manage", "candidates.manage", "reviews.assign", "interviews.schedule", "feedback.confidential", "forms.edit",
    "templates.edit", "people.manage", "departments.manage",
  ],
  super_admin: (Object.keys(PERMISSION_NAMES) as Permission[]).filter((p) => p !== "calls.log"),
};

/** Why a role cannot have a power, or undefined when it can. The backend refuses these too. */
function notFor(power: Permission, role: AccountRole) {
  if (power === "calls.log" && role !== "hr") return "Only for HR";
  if (power === "candidates.manage" && role === "employee") return "Employees only see the candidates assigned to them";
}

/** Adds someone (no id), or changes one person's role, permissions and work details. */
export function PersonPage({ id }: { id?: string }) {
  const { value, error, reload } = useLoaded(id ?? "new", async () => {
    const [account, employees, teams] = await Promise.all([id ? loadAccount(id) : undefined, id ? loadEmployees() : [], loadTeams()]);
    return { account, employee: employees.find((e) => e.user_id === id), teams };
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

function PersonForm({ account, employee, teams }: { account?: AccountDetail; employee?: Employee; teams: Team[] }) {
  const { data, me, openDialog, run, reload } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const router = useRouter();
  const saved = (account?.permissions ?? []) as Permission[];
  const isMe = account?.id === me.userId;
  // only a super admin changes a super admin
  const locked = !!account && !mayManageRole(me, account.role);

  const [name, setName] = useState(account?.name ?? "");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AccountRole>(account?.role ?? "employee");
  const [powers, setPowers] = useState<Permission[]>(saved);
  const [jobTitle, setJobTitle] = useState(employee?.job_title ?? "");
  const [joinedOn, setJoinedOn] = useState(employee?.joined_on ?? today());
  const [leftOn, setLeftOn] = useState(employee?.left_on ?? "");
  const [teamId, setTeamId] = useState(employee?.team_id ?? NOBODY);
  const [managerId, setManagerId] = useState(employee?.manager_id ?? NOBODY);

  const [birthDate, setBirthDate] = useState(employee?.date_of_birth ?? "");
  const [bloodGroup, setBloodGroup] = useState(employee?.blood_group ?? NOBODY);
  const [contactName, setContactName] = useState(employee?.emergency_contact_name ?? "");
  const [contactPhone, setContactPhone] = useState(employee?.emergency_contact_phone ?? "");

  const roles = (Object.keys(ROLE_NAMES) as AccountRole[]).filter(
    (r) => mayManageRole(me, r),
  );
  const changeRole = (next: AccountRole) => {
    setRole(next);
    // a new person starts with the role's powers. Someone who is here only loses what the role may not have
    if (!account) setPowers(STARTS_WITH[next]);
    else setPowers((p) => p.filter((x) => !notFor(x, next)));
  };
  const toggle = (power: Permission, on: boolean) =>
    setPowers((p) => {
      if (!on) return p.filter((x) => x !== power && !(power === "pay.view" && x === "calls.log"));
      // people who log calls write down the pay
      return [...new Set([...p, power, ...(power === "calls.log" ? (["pay.view"] as const) : [])])];
    });

  const outOfReach = (power: Permission) => !mayGive(me, power);

  const save = () => {
    if (!name.trim()) return setError("Add a name.");
    if (!account && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Add their company email.");
    if (!jobTitle.trim() || !joinedOn) return setError("Add a job title and the day they joined.");
    if (leftOn && leftOn < joinedOn) return setError("The last day must be after the day they joined.");
    if (contactPhone.trim() && !isPhone(contactPhone.trim())) return setError("Enter a valid emergency contact number.");
    const work: WorkDetails = {
      job_title: jobTitle.trim(),
      joined_on: joinedOn,
      team_id: chosen(teamId),
      manager_id: chosen(managerId),
      date_of_birth: birthDate || null,
      blood_group: chosen(bloodGroup),
      emergency_contact_name: contactName.trim() || null,
      emergency_contact_phone: contactPhone.trim() || null,
    };
    const changes = (from: Permission[]) =>
      Object.fromEntries(
        (Object.keys(PERMISSION_NAMES) as Permission[])
          // what the role may not have is dropped by the backend
          .filter((p) => powers.includes(p) !== from.includes(p) && !notFor(p, role))
          .map((p) => [p, powers.includes(p)]),
      );
    void submit(async () => {
      if (!account) {
        await createAccount({
          email: email.trim(),
          name: name.trim(),
          role,
          permissions: changes(STARTS_WITH[role]),
          employee: work,
        });
      } else {
        const permissions = changes(saved);
        await updateAccount(account.id, {
          name: name.trim(),
          // nobody changes their own role or powers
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
          <TextField label="Joined on" type="date" value={joinedOn} onChange={setJoinedOn} />
          {employee ? <TextField label="Last day (when they leave)" type="date" min={joinedOn} value={leftOn} onChange={setLeftOn} /> : null}
        </div>
      </section>

      <section>
        <h3>Birthday and emergency details</h3>
        <p>They can change these on their own profile. Their birthday is a free day off and shows in the leave calendar.</p>
        <div className={TWO_COLUMNS}>
          <TextField label="Date of birth" type="date" max={today()} value={birthDate} onChange={setBirthDate} />
          <SelectField
            label="Blood group"
            value={bloodGroup}
            onChange={setBloodGroup}
            options={[orNobody("Not set"), ...BLOOD_GROUPS.map((group) => ({ value: group, label: group }))]}
          />
          <TextField label="Emergency contact name" value={contactName} onChange={setContactName} />
          <TextField label="Emergency contact number" type="tel" value={contactPhone} onChange={setContactPhone} />
        </div>
      </section>

      {isMe ? (
        <section>
          <h3>Role and permissions</h3>
          <p>Another admin has to change your own role and permissions.</p>
        </section>
      ) : (
        <>
          <section>
            <h3>Role</h3>
            <p>{account ? "Changing the role keeps the permissions below, unless the new role may not have them." : "The role ticks its usual permissions below. You can change them."}</p>
            <div className="sm:max-w-[280px]">
              <SelectField
                label="Role"
                value={role}
                onChange={(value) => changeRole(value as AccountRole)}
                options={roles.map((r) => ({ value: r, label: ROLE_NAMES[r] }))}
              />
            </div>
          </section>
          {PERMISSION_GROUPS.map((group) => (
            <section key={group.title}>
              <h3>
                {group.title}
                <small>
                  {group.powers.filter((p) => powers.includes(p)).length} of {group.powers.length} on
                </small>
              </h3>
              <p>
                {group.note}
                {group.powers.some(outOfReach) ? " You cannot change the faded ones, because you do not have them yourself." : null}
              </p>
              <div role="group" aria-label={`${group.title} permissions`} className="ticks">
                {group.powers.map((power) => (
                  <Tick
                    key={power}
                    checked={powers.includes(power)}
                    disabled={!!notFor(power, role) || outOfReach(power)}
                    note={notFor(power, role)}
                    onChange={(event) => toggle(power, event.target.checked)}
                  >
                    {PERMISSION_NAMES[power]}
                  </Tick>
                ))}
              </div>
            </section>
          ))}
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
