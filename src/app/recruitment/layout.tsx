"use client";

import type { ReactNode } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { usesRecruitment } from "@/shared/lib/access";

export default function Layout({ children }: { children: ReactNode }) {
  return <AccessGate allow={usesRecruitment}>{children}</AccessGate>;
}
