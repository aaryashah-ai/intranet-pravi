"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { TemplatesView } from "@/features/recruitment/templates-view";
import { can } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "templates.edit")} otherwise="/recruitment/jobs">
      <TemplatesView />
    </AccessGate>
  );
}
