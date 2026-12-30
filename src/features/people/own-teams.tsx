"use client";

import { loadOwnTeams } from "@/shared/api/people";
import { plural } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { EmptyState } from "@/shared/ui/empty-state";
import { LoadState } from "@/shared/ui/load-state";
import { TeamTree } from "./team-tree";

/** The teams one is in, from the person directly above oneself down. The backend leaves out everyone higher up. */
export function OwnTeams() {
  const { value: teams, error, reload } = useLoaded("own", loadOwnTeams);
  if (!teams) return <LoadState error={error} onRetry={reload} />;
  if (!teams.length) return <EmptyState title="You are not in a team yet" note="Ask HR to add you to one." />;
  return teams.map((team) => (
    <section key={team.team_id} className="mb-9">
      <h2>{team.team_name}</h2>
      <p className="mt-1.5 mb-3 text-[13.5px] text-foreground/55">{plural(team.people.length, "person", "people")}</p>
      <TeamTree people={team.people} hasManager />
    </section>
  ));
}
