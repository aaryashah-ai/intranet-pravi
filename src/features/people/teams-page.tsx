"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/controls";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { SelectField } from "@/shared/ui/select";
import { MUTED } from "@/shared/ui/styles";
import { Tag } from "@/shared/ui/tag";
import { chosen, NOBODY, orNobody, personOptions } from "@/features/recruitment/dialogs/shared";
import { loadDepartments, loadTeams, saveDepartment, saveTeam, type Team } from "@/shared/api/people";
import { cn } from "@/shared/lib/cn";
import { nameOf } from "@/shared/lib/people";
import type { Department } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { can, canAny } from "@/shared/lib/access";

/** Departments, each with its teams. A person's department is the one of their team. */
export function TeamsPage() {
  const { me, openDialog, reload: reloadApp } = useApp();
  const mayChange = canAny(me, "departments.update", "departments.delete");
  const { value, error, reload } = useLoaded("teams", async () => {
    const [departments, teams] = await Promise.all([loadDepartments(), loadTeams()]);
    return { departments, teams };
  });
  const onSaved = async () => {
    await Promise.all([reload(), reloadApp()]);
  };
  const editDepartment = (department?: Department) => openDialog(<DepartmentDialog department={department} onSaved={onSaved} />);

  return (
    <>
      <PageHeader title="Departments and Teams" note="Jobs belong to a department, and people to a team.">
        {can(me, "departments.create") ? (
          <Button variant="primary" onClick={() => editDepartment()}>
            <Plus className="size-4" />
            Add a Department
          </Button>
        ) : null}
      </PageHeader>
      {!value ? (
        <LoadState error={error} onRetry={reload} />
      ) : value.departments.length ? (
        <div className="grid items-start gap-8 lg:grid-cols-2">
          {value.departments.map((department) => {
            const teams = value.teams.filter((t) => t.department_id === department.id);
            const editTeam = (team?: Team) =>
              openDialog(<TeamDialog team={team} department={department} siblings={teams} onSaved={onSaved} />);
            return (
              <Panel
                key={department.id}
                title={department.name + (department.active ? "" : " (closed)")}
                description={department.headId ? `Led by ${nameOf(department.headId)}` : "No head chosen"}
                action={
                  <span className="flex gap-2">
                    {mayChange ? <Button onClick={() => editDepartment(department)}>Edit</Button> : null}
                    {department.active && can(me, "departments.create") ? <Button onClick={() => editTeam()}>Add a Team</Button> : null}
                  </span>
                }
              >
                {teams.length ? (
                  teams.map((team) => (
                    <div key={team.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-medium">
                          <Link href={`/people/teams/${team.id}`} className="font-semibold text-(--blue) hover:underline">
                            {team.name}
                          </Link>
                          {team.is_active ? null : <Tag>Closed</Tag>}
                        </span>
                        <span className={cn("block text-[12.5px]", MUTED)}>
                          {[
                            team.parent_team_id && `Part of ${teams.find((t) => t.id === team.parent_team_id)?.name ?? "another team"}`,
                            team.manager_id ? `Managed by ${nameOf(team.manager_id)}` : "No manager yet",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      {mayChange ? (
                        <Button aria-label={`Edit ${team.name}`} onClick={() => editTeam(team)}>
                          Edit
                        </Button>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className={cn("px-4 py-3.5 text-[13.5px]", MUTED)}>No teams yet.</p>
                )}
              </Panel>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No Departments Yet" note="Add the first one. You need it before you can post a job." />
      )}
    </>
  );
}

function ActiveSwitch({ on, onChange, note }: { on: boolean; onChange: (on: boolean) => void; note: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-[14px]">
      <span>
        In use
        <span className="block text-[12.5px] text-foreground/50">{note}</span>
      </span>
      <Switch label="In use" checked={on} onChange={onChange} />
    </div>
  );
}

function DepartmentDialog({ department, onSaved }: { department?: Department; onSaved: () => Promise<void> }) {
  const { data } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const [name, setName] = useState(department?.name ?? "");
  const [headId, setHeadId] = useState(department?.headId ?? NOBODY);
  const [active, setActive] = useState(department?.active ?? true);
  const save = () => {
    if (!name.trim()) return setError("Add a name.");
    void submit(async () => {
      await saveDepartment(department?.id ?? null, {
        name: name.trim(),
        head_id: chosen(headId),
        ...(department && { is_active: active }),
      });
      await onSaved();
    }, "Department saved");
  };
  return (
    <Dialog title={department ? "Edit Department" : "Add a Department"}>
      <DialogForm submitLabel="Save Department" error={error} busy={busy} onSubmit={save}>
        <TextField label="Name" required value={name} onChange={setName} />
        <SelectField
          label="Head"
          hint="Approves leave for people without a manager."
          value={headId}
          onChange={setHeadId}
          options={[orNobody("Not set"), ...personOptions(data.people.map((p) => p.id))]}
        />
        {department ? <ActiveSwitch on={active} onChange={setActive} note="Off closes it for new jobs and people. Nothing is deleted." /> : null}
      </DialogForm>
    </Dialog>
  );
}

interface TeamDialogProps {
  team?: Team;
  department: Department;
  /** Teams of the same department, one of which it can be part of. */
  siblings: Team[];
  onSaved: () => Promise<void>;
}

export function TeamDialog({ team, department, siblings, onSaved }: TeamDialogProps) {
  const { data } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const [name, setName] = useState(team?.name ?? "");
  const [managerId, setManagerId] = useState(team?.manager_id ?? NOBODY);
  const [parentId, setParentId] = useState(team?.parent_team_id ?? NOBODY);
  const [active, setActive] = useState(team?.is_active ?? true);
  const save = () => {
    if (!name.trim()) return setError("Add a name.");
    if (managerId === NOBODY) return setError("Choose a manager.");
    void submit(async () => {
      await saveTeam(team?.id ?? null, {
        name: name.trim(),
        department_id: department.id,
        manager_id: chosen(managerId),
        parent_team_id: chosen(parentId),
        ...(team && { is_active: active }),
      });
      await onSaved();
    }, "Team saved");
  };
  return (
    <Dialog title={team ? "Edit Team" : "Add a Team"} note={department.name}>
      <DialogForm submitLabel="Save Team" error={error} busy={busy} onSubmit={save}>
        <TextField label="Name" required value={name} onChange={setName} />
        <SelectField
          label="Manager" required
          hint="Stands under a super admin and above everyone else in the team."
          value={managerId}
          onChange={setManagerId}
          options={[...(team?.manager_id ? [] : [orNobody("Choose someone")]), ...personOptions(data.people.map((p) => p.id))]}
        />
        <SelectField
          label="Part of"
          value={parentId}
          onChange={setParentId}
          options={[
            orNobody("No other team"),
            ...siblings.filter((t) => t.is_active && t.id !== team?.id).map((t) => ({ value: t.id, label: t.name })),
          ]}
        />
        {team ? <ActiveSwitch on={active} onChange={setActive} note="Off also closes the teams that are part of it." /> : null}
      </DialogForm>
    </Dialog>
  );
}
