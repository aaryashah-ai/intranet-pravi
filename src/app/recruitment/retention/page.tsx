"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { PastReviewPage } from "@/features/recruitment/past-review-page";
import { can } from "@/shared/lib/access";

/** The monthly email to HR links here. */
export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "candidates.read")} otherwise="/recruitment/jobs">
      <PastReviewPage />
    </AccessGate>
  );
}
