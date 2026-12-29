"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { PeoplePage } from "@/features/people/people-page";
import { can } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "people.manage")} otherwise="/people/teams">
      <PeoplePage />
    </AccessGate>
  );
}
