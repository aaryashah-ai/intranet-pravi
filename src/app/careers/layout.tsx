import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/shared/ui/logo";

export const metadata: Metadata = { robots: { index: true } };
/** Jobs open and close at any time, so these pages are never built ahead. */
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="pv-careers">
      <header>
        <Link href="/careers" aria-label="Pravi careers">
          <Logo alt="Pravi" />
        </Link>
      </header>
      <main>{children}</main>
      <footer>© {new Date().getFullYear()} Pravi Research</footer>
    </div>
  );
}
