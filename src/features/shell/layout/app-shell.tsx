"use client";

import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { JoiningPage } from "@/features/onboarding/own/joining-page";
import { cn } from "@/shared/lib/cn";
import { areaOf, pageKeyOf } from "@/shared/lib/navigation";
import { isPublicPath, LOGIN_PATH } from "@/shared/lib/session";
import { useApp } from "@/shared/store/app-store";
import { Logo } from "@/shared/ui/logo";
import { AssistantProvider } from "@/features/assistant/assistant-provider";
import { AssistantPanel } from "@/features/assistant/assistant-panel";
import { NotificationPanel } from "../notifications/notification-panel";
import { Toaster } from "../notifications/toaster";
import { Button } from "@/shared/ui/button";
import { MobileTabs } from "./mobile-tabs";
import { TopBar } from "./top-bar";

/** Shows the login page and the public careers pages on their own, and every other page in the frame. */
export function AppShell({ children }: { children: ReactNode }) {
  const { session } = useApp();
  const pathname = usePathname();
  const standsAlone = pathname === LOGIN_PATH || isPublicPath(pathname);
  return (
    <MotionConfig reducedMotion="user">
      {standsAlone ? (
        <div id="root">{children}</div>
      ) : session === "in" ? (
        <Frame>{children}</Frame>
      ) : session === "joining" ? (
        <JoiningPage />
      ) : session === "out" ? null : (
        <Opening />
      )}
    </MotionConfig>
  );
}

/** While the app opens, or when it cannot. */
function Opening() {
  const { session, start } = useApp();
  return (
    <div className="pv-opening">
      <Logo />
      {session === "failed" ? (
        <div role="alert">
          <p>The intranet is not responding right now.</p>
          <Button variant="primary" onClick={() => void start()}>
            Try Again
          </Button>
        </div>
      ) : (
        <p role="status" className="sr-only">
          Opening
        </p>
      )}
    </div>
  );
}

/** Top bar, page and everything that can open over it. */
function Frame({ children }: { children: ReactNode }) {
  const { dialog } = useApp();
  const pathname = usePathname();
  const area = areaOf(pathname);
  const isHome = area === "home";

  return (
    <AssistantProvider>
      <div id="root">
        <div className={cn("pv-shell", isHome && "is-home")}>
          <TopBar isHome={isHome} />
          {area === "settings" ? (
            children
          ) : (
            <PageMain
              key={pageKeyOf(pathname)}
              className={cn("mx-auto w-full max-w-[1240px] min-w-0 px-4 pt-6 pb-8 sm:px-6", isHome && "pv-land")}
            >
              {children}
            </PageMain>
          )}
        </div>
        {dialog}
      </div>
      {isHome ? null : <MobileTabs />}
      <NotificationPanel />
      <AssistantPanel />
      <Toaster />
    </AssistantProvider>
  );
}

/** <main> that slides its blocks in when a page opens. */
function PageMain({ className, children }: { className: string; children: ReactNode }) {
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setEntering(false), 900);
    return () => window.clearTimeout(timer);
  }, []);
  return <main className={cn(className, entering && "pv-enter")}>{children}</main>;
}
