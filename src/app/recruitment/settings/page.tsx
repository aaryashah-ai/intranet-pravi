"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { SettingsView } from "@/features/recruitment/settings-view";
import { isSuperAdmin } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={isSuperAdmin} otherwise="/recruitment/jobs">
      <SettingsView />
    </AccessGate>
  );
}
