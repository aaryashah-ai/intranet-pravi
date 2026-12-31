"use client";

import { useParams } from "next/navigation";
import { AutomaticEmailPage } from "@/features/recruitment/automatic-email-page";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { can } from "@/shared/lib/access";

export default function Page() {
  const { key } = useParams<{ key: string }>();
  return (
    <AccessGate allow={(me) => can(me, "templates.edit")} otherwise="/recruitment/jobs">
      <AutomaticEmailPage emailKey={key} />
    </AccessGate>
  );
}
