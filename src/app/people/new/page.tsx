"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { PersonPage } from "@/features/people/person-page";
import { can } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "people.manage")} otherwise="/people/teams">
      <PersonPage />
    </AccessGate>
  );
}
