"use client";

import { use } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { FormTemplatePage } from "@/features/onboarding/form-templates";
import { can } from "@/shared/lib/access";

export default function Page({ params, searchParams }: PageProps<"/people/joiners/forms/[id]">) {
  const { id } = use(params);
  const { copy } = use(searchParams);
  return (
    <AccessGate allow={(me) => can(me, "onboarding_forms.read")}>
      <FormTemplatePage key={id} id={id} copyOf={typeof copy === "string" ? copy : undefined} />
    </AccessGate>
  );
}
