"use client";

import { use } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { TeamPage } from "@/features/people/team-page";
import { can } from "@/shared/lib/access";

export default function Page({ params }: PageProps<"/people/teams/[id]">) {
  const { id } = use(params);
  return (
    <AccessGate allow={(me) => can(me, "departments.manage")} otherwise="/">
      <TeamPage key={id} id={id} />
    </AccessGate>
  );
}
