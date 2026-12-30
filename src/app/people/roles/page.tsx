"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { RolesPage } from "@/features/people/roles-page";
import { isSuperAdmin } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={isSuperAdmin} otherwise="/">
      <RolesPage />
    </AccessGate>
  );
}
