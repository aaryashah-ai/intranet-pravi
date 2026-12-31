"use client";

import { chosen, NOBODY, orNobody, personOptions, TWO_COLUMNS } from "@/features/recruitment/dialogs/shared";
import type { OnboardingPlan, TeamChoice } from "@/shared/api/onboarding";
import { mayGiveRole, ROLE_NAMES } from "@/shared/lib/access";
import { addDays, today } from "@/shared/lib/format";
import type { AccountRole } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { DateField } from "@/shared/ui/date-field";
import { SelectField } from "@/shared/ui/select";

export interface Plan {
  joiningOn: string;
  role: AccountRole;
  teamId: string;
  managerId: string;
  experienced: boolean;
  /** "" follows the joining date. */
  dueOn: string;
}

export const newPlan = (values: Partial<Plan> = {}): Plan => ({
  joiningOn: "",
  role: "employee",
  teamId: NOBODY,
  managerId: NOBODY,
  experienced: false,
  dueOn: "",
  ...values,
});

/** A week before joining, but never in less than two days. The backend uses the same rule. */
export function dueDay({ joiningOn, dueOn }: Plan) {
  if (dueOn) return dueOn;
  if (!joiningOn) return addDays(today(), 7);
  const week = addDays(joiningOn, -7);
  const soonest = addDays(today(), 2);
  return week > soonest ? week : soonest;
}

export const planValues = (plan: Plan): OnboardingPlan => ({
  role: plan.role,
  team_id: chosen(plan.teamId),
  manager_id: chosen(plan.managerId),
  is_experienced: plan.experienced,
  due_on: dueDay(plan),
});

const ROLES: AccountRole[] = ["employee", "hr", "admin", "super_admin"];

/** The access they get after HR has verified the forms. */
export function RoleField({ role, onChange }: { role: AccountRole; onChange: (role: AccountRole) => void }) {
  const { me } = useApp();
  return (
    <SelectField
      label="Role"
      value={role}
      onChange={(value) => onChange(value as AccountRole)}
      options={ROLES.filter((value) => value === role || mayGiveRole(me, value)).map((value) => ({ value, label: ROLE_NAMES[value] }))}
    />
  );
}

interface PlanFieldsProps {
  plan: Plan;
  onChange: (plan: Plan) => void;
  teams: TeamChoice[];
  /** Teams of this department come first. */
  departmentId?: string;
}

/** Where a new person will work, and which documents they are asked for. */
export function PlanFields({ plan, onChange, teams, departmentId }: PlanFieldsProps) {
  const { data } = useApp();
  const set = (values: Partial<Plan>) => onChange({ ...plan, ...values });
  const near = (team: TeamChoice) => (team.department_id === departmentId ? 0 : 1);
  const ordered = [...teams].sort((a, b) => near(a) - near(b) || a.name.localeCompare(b.name));
  const people = [...data.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => p.id);
  return (
    <>
      <div className={TWO_COLUMNS}>
        <DateField label="Joining date" value={plan.joiningOn} onChange={(joiningOn) => set({ joiningOn })} min={today()} optional />
        <DateField label="Forms needed by" value={dueDay(plan)} onChange={(dueOn) => set({ dueOn })} min={today()} />
        <SelectField
          label="Team"
          value={plan.teamId}
          onChange={(teamId) => {
            const lead = teams.find((t) => t.id === teamId)?.manager_id;
            set({ teamId, ...(plan.managerId === NOBODY && lead ? { managerId: lead } : {}) });
          }}
          options={[orNobody("Decide later"), ...ordered.map((t) => ({ value: t.id, label: t.name }))]}
        />
        <SelectField
          label="Reports to"
          value={plan.managerId}
          onChange={(managerId) => set({ managerId })}
          search="Find a person"
          options={[orNobody(plan.teamId === NOBODY ? "Decide later" : "The team's manager"), ...personOptions(people)]}
        />
        <RoleField role={plan.role} onChange={(role) => set({ role })} />
      </div>
      <fieldset className="jn-kind">
        <legend>Documents for</legend>
        {[
          { experienced: false, name: "A fresher", note: "Identity, degree and bank" },
          { experienced: true, name: "Someone experienced", note: "Plus salary slips and PF" },
        ].map((kind) => (
          <label key={kind.name}>
            <input type="radio" name="kind" checked={plan.experienced === kind.experienced} onChange={() => set({ experienced: kind.experienced })} />
            <span>
              <b>{kind.name}</b>
              {kind.note}
            </span>
          </label>
        ))}
      </fieldset>
    </>
  );
}
