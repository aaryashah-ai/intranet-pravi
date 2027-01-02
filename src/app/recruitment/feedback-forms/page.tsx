"use client";

import { AccessGate } from "@/features/shell/layout/access-gate";
import { FeedbackFormsView } from "@/features/recruitment/feedback-forms-view";
import { can, isSuperAdmin } from "@/shared/lib/access";

export default function Page() {
  return (
    <AccessGate allow={(me) => can(me, "feedback_forms.read") || isSuperAdmin(me)} otherwise="/recruitment/jobs">
      <FeedbackFormsView />
    </AccessGate>
  );
}
