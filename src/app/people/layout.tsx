"use client";

import type { ReactNode } from "react";
import { AccessGate } from "@/features/shell/layout/access-gate";
import { usesPeople } from "@/shared/lib/access";

export default function Layout({ children }: { children: ReactNode }) {
  return <AccessGate allow={usesPeople}>{children}</AccessGate>;
}
