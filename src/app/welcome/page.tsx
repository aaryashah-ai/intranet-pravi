import type { Metadata } from "next";
import { WelcomePage } from "@/features/onboarding/welcome/welcome-page";

export const metadata: Metadata = { title: "Your Pravi account", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page() {
  return <WelcomePage />;
}
