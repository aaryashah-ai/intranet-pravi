"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { Me } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";

/**
 * Shows a page only to the people it is for and sends everyone else on.
 * This only tidies the screen. The backend checks every request itself.
 */
export function AccessGate({ allow, otherwise = "/", children }: { allow: (me: Me) => boolean; otherwise?: string; children: ReactNode }) {
  const { me } = useApp();
  const router = useRouter();
  const allowed = allow(me);
  useEffect(() => {
    if (!allowed) router.replace(otherwise);
  }, [allowed, otherwise, router]);
  return allowed ? children : null;
}
