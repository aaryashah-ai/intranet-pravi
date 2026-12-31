"use client";

import { use } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { JoinerPage } from "@/features/onboarding/joiner-page";
import { can } from "@/shared/lib/access";

export default function Page({ params }: PageProps<"/people/joiners/[id]">) {
  const { id } = use(params);
  return (
    <AccessGate allow={(me) => can(me, "onboarding.manage")}>
      <JoinerPage key={id} id={id} />
    </AccessGate>
  );
}
