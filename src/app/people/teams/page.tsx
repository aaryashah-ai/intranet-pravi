"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { TeamsPage } from "@/features/people/teams-page";
import { can } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "departments.manage")} otherwise="/">
      <TeamsPage />
    </AccessGate>
  );
}
