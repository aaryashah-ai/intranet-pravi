"use client";

import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ROLE_NAMES } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { areaOf } from "@/shared/lib/navigation";
import { personOf } from "@/shared/lib/people";
import { useApp } from "@/shared/store/app-store";
import { Avatar } from "@/shared/ui/avatar";
import { moveMenuFocus, useAnchoredPosition, useIsClient, useOutsidePress } from "@/shared/ui/popover";
import { EASE, FOCUS_RING, POPOVER_SHADOW } from "@/shared/ui/styles";

/** Account menu in the top bar, the same on every page. */
export function UserMenu() {
  const { me, leavePage, logOut } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const isClient = useIsClient();
  const title = personOf(me.userId)?.jobTitle || ROLE_NAMES[me.role];

  const items = [{ label: "Log out", icon: LogOut, onSelect: logOut }];
  // no link to the page you are already on
  if (areaOf(pathname) !== "settings") {
    items.unshift({
      label: "My profile",
      icon: UserRound,
      onSelect: () => leavePage(() => router.push("/settings/profile")),
    });
  }

  useAnchoredPosition(open, button, panel, { minWidth: 240 });
  useOutsidePress(open, [button, panel], () => setOpen(false));
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${me.name}, ${title}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "pv-user flex h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-[9px] px-1.5 text-right hover:bg-foreground/[0.04]",
          FOCUS_RING,
        )}
      >
        <span className="pv-user-name">
          <span className="block truncate text-[13px] leading-[18px] font-medium text-foreground">{me.name}</span>
          <span className="block truncate text-[12px] leading-4 text-foreground/50">{title}</span>
        </span>
        <Avatar name={me.name} size={32} className="text-[11px]!" />
        <ChevronDown className="pv-user-arrow size-4 shrink-0 text-foreground/40" strokeWidth={1.9} />
      </button>
      {isClient
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={panel}
                  role="menu"
                  aria-label="Account"
                  onKeyDown={(event) => {
                    if (moveMenuFocus(event)) return;
                    if (event.key !== "Escape" && event.key !== "Tab") return;
                    if (event.key === "Escape") event.preventDefault();
                    setOpen(false);
                    button.current?.focus();
                  }}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1, transition: { duration: 0.2, ease: EASE } }}
                  exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12, ease: EASE } }}
                  style={{ transformOrigin: "right top" }}
                  className={cn(
                    "fixed z-[1000] w-[240px] overflow-hidden rounded-2xl bg-(--sb-pop) p-1.5 font-sans text-foreground",
                    POPOVER_SHADOW,
                  )}
                >
                  <div className="flex items-center gap-2.5 px-2.5 pt-1.5 pb-2">
                    <Avatar name={me.name} className="text-[11px]!" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-medium">{me.name}</span>
                      <span className="block truncate text-[12.5px] text-foreground/50">{title}</span>
                    </span>
                  </div>
                  <div role="separator" className="mx-2.5 my-1 h-px bg-foreground/[0.07]" />
                  {items.map(({ label, icon: Icon, onSelect }) => (
                    <button
                      key={label}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpen(false);
                        onSelect();
                      }}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-[var(--r-control,10px)] px-2.5 py-2 text-left text-[13.5px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05]"
                    >
                      <Icon className="size-4 shrink-0 text-foreground/60" strokeWidth={1.75} />
                      {label}
                    </button>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}
