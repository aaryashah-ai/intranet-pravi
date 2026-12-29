import type { Metadata, Viewport } from "next";
import { DM_Sans, DM_Serif_Display } from "next/font/google";
import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/layout/app-shell";
import { AppProvider } from "@/shared/store/app-store";
import "./globals.css";

const sans = DM_Sans({ subsets: ["latin"], axes: ["opsz"], variable: "--font-dm-sans", adjustFontFallback: false });
const serif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--font-dm-serif", adjustFontFallback: false });

export const metadata: Metadata = {
  title: "Pravi Intranet",
  description: "ATS, HRMS and IAM Permissions at Pravi Research.",
  // the careers pages switch this back on for themselves
  robots: { index: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
