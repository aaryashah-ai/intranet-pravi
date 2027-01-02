"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadDepartments, loadTeams, loadTeamTree } from "@/shared/api/people";
import { can, canAny } from "@/shared/lib/access";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { TeamDialog } from "./teams-page";
import { TeamTree } from "./team-tree";

/** One team: everyone in it, by who reports to whom. */
export function TeamPage({ id }: { id: string }) {
  const { me, openDialog, reload: reloadApp } = useApp();
  const router = useRouter();
  const { value, error, reload } = useLoaded(id, async () => {
    const [departments, teams] = await Promise.all([loadDepartments(), loadTeams()]);
    return { departments, teams, tree: teams.some((t) => t.id === id) ? await loadTeamTree(id) : null };
  });
  const team = value?.teams.find((t) => t.id === id);
  const department = value?.departments.find((d) => d.id === team?.department_id);
  const parent = value?.teams.find((t) => t.id === team?.parent_team_id);
  const inside = value?.teams.filter((t) => t.parent_team_id === id) ?? [];
  const members = value?.tree?.people.filter((p) => p.in_team) ?? [];
  const count = `${members.length} ${members.length === 1 ? "person" : "people"}`;
  const addPerson = () => router.push(`/people/new?team=${id}`);

  const editTeam = () => {
    if (!value || !team || !department) return;
    openDialog(
      <TeamDialog
        team={team}
        department={department}
        siblings={value.teams.filter((t) => t.department_id === department.id)}
        onSaved={async () => {
          await Promise.all([reload(), reloadApp()]);
        }}
      />,
    );
  };

  return (
    <>
      <Link href="/people/teams" className="pv-back">
        ← Teams
      </Link>
      {!value ? (
        <LoadState error={error} onRetry={reload} />
      ) : !team || !department || !value.tree ? (
        <EmptyState title="This team does not exist" note="Choose another one under Teams." />
      ) : (
        <>
          <PageHeader title={team.name} note={[department.name, parent && `Part of ${parent.name}`, count, !team.is_active && "Closed"].filter(Boolean).join(" · ")}>
            {can(me, "people.create") && team.selectable ? <Button onClick={addPerson}>Add a person</Button> : null}
            {canAny(me, "departments.update", "departments.delete") ? <Button onClick={editTeam}>Edit</Button> : null}
          </PageHeader>
          <TeamTree people={value.tree.people} hasManager={value.tree.has_manager} onChooseManager={editTeam} />
          {inside.length ? (
            <section className="mt-9">
              <h2>Teams inside this one</h2>
              <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[14.5px]">
                {inside.map((t) => (
                  <li key={t.id}>
                    <Link href={`/people/teams/${t.id}`} className="font-semibold text-(--blue) hover:underline">
                      {t.name}
                    </Link>
                    {t.is_active ? "" : " (closed)"}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
