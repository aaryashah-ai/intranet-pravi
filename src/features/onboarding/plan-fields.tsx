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
  /** "" follows the joining date. */
  dueOn: string;
}

export const newPlan = (values: Partial<Plan> = {}): Plan => ({
  joiningOn: "",
  role: "employee",
  teamId: NOBODY,
  managerId: NOBODY,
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
  due_on: dueDay(plan),
});

const ROLES: AccountRole[] = ["employee", "hr", "admin", "super_admin"];

/** The access they get after HR has verified the forms. */
export function RoleField({ role, onChange, required }: { role: AccountRole; onChange: (role: AccountRole) => void; required?: boolean }) {
  const { me } = useApp();
  return (
    <SelectField
      required={required}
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

/** Where a new person will work. */
export function PlanFields({ plan, onChange, teams, departmentId }: PlanFieldsProps) {
  const { data } = useApp();
  const set = (values: Partial<Plan>) => onChange({ ...plan, ...values });
  const near = (team: TeamChoice) => (team.department_id === departmentId ? 0 : 1);
  const ordered = [...teams].sort((a, b) => near(a) - near(b) || a.name.localeCompare(b.name));
  const people = [...data.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => p.id);
  return (
    <div className={TWO_COLUMNS}>
      <DateField label="Joining date" value={plan.joiningOn} onChange={(joiningOn) => set({ joiningOn })} min={today()} required />
      <RoleField required role={plan.role} onChange={(role) => set({ role })} />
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
    </div>
  );
}
