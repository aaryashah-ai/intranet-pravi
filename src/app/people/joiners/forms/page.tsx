"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { FormTemplates } from "@/features/onboarding/form-templates";
import { can } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "onboarding_forms.read")}>
      <FormTemplates />
    </AccessGate>
  );
}
