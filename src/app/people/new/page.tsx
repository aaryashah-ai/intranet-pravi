"use client";

import { use } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { PersonPage } from "@/features/people/person-page";
import { can } from "@/shared/lib/access";

export default function Page({ searchParams }: PageProps<"/people/new">) {
  const { team, from } = use(searchParams);
  return (
    <AccessGate allow={(me) => can(me, "people.create")} otherwise="/people/teams">
      <PersonPage teamId={typeof team === "string" ? team : undefined} applicationId={typeof from === "string" ? from : undefined} />
    </AccessGate>
  );
}
