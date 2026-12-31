"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { FormEditor } from "@/features/onboarding/form-editor";
import { can } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "onboarding.manage")}>
      <FormEditor />
    </AccessGate>
  );
}
