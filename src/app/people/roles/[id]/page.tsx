"use client";

import { use } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { RolePage } from "@/features/people/role-page";
import { isSuperAdmin } from "@/shared/lib/access";

export default function Page({ params }: PageProps<"/people/roles/[id]">) {
  const { id } = use(params);
  return (
    <AccessGate allow={isSuperAdmin} otherwise="/">
      <RolePage key={id} id={id} />
    </AccessGate>
  );
}
