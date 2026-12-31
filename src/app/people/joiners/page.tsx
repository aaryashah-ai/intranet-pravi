"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { JoinersPage } from "@/features/onboarding/joiners-page";
import { can } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "onboarding.manage")}>
      <JoinersPage />
    </AccessGate>
  );
}
