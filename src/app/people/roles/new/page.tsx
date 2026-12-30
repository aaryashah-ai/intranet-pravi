"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { RolePage } from "@/features/people/role-page";
import { isSuperAdmin } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={isSuperAdmin} otherwise="/">
      <RolePage />
    </AccessGate>
  );
}
