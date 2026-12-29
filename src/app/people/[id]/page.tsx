"use client";

import { use } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { PersonPage } from "@/features/people/person-page";
import { can } from "@/shared/lib/access";

export default function Page({ params }: PageProps<"/people/[id]">) {
  const { id } = use(params);
  return (
    <AccessGate allow={(me) => can(me, "people.manage")} otherwise="/people/teams">
      <PersonPage key={id} id={id} />
    </AccessGate>
  );
}
