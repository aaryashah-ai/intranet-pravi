"use client";

import { X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { cn } from "@/shared/lib/cn";
import { withInitials } from "@/shared/lib/format";
import { useApp } from "@/shared/store/app-store";
import { Button } from "./button";
import { OneAtATime, useGroup } from "./one-at-a-time";
import { EASE, POPOVER_SHADOW } from "./styles";

/** Moves focus into a pop-up, keeps Tab inside it, and gives focus back when it closes. */
export function useFocusTrap(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    ref.current?.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [ref]);

  return (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !ref.current) return;
    const items = Array.from(
      ref.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), select, textarea, [href]",
      ),
    ).filter((el) => el.tabIndex !== -1);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const at = document.activeElement;
    if (event.shiftKey && (at === first || at === ref.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && at === last) {
      event.preventDefault();
      first.focus();
    }
  };
}

interface DialogProps {
  title: string;
  note?: string;
  /** Note is a person's name, so show their initials. */
  notePerson?: boolean;
  /** Room for a list with several fields on each row. */
  wide?: boolean;
  /** Gives the pop-up a coloured head with this beside the title. */
  icon?: ReactNode;
  /** Shown at the end of that head, such as a number that matters here. */
  aside?: ReactNode;
  children: ReactNode;
}

/** Pop-up. Closes with Escape, the cross, or a press outside unless something was typed in it. Stays while it is saving. */
export function Dialog(props: DialogProps) {
  return (
    <OneAtATime>
      <Frame {...props} />
    </OneAtATime>
  );
}

function Frame({ title, note, notePerson = false, wide = false, icon, aside, children }: DialogProps) {
  const saving = !!useGroup()?.busy;
  const { openDialog } = useApp();
  const panel = useRef<HTMLDivElement>(null);
  const trapFocus = useFocusTrap(panel);
  const titleId = useId();
  const typed = useRef(false);
  const close = () => openDialog(null);

  // on the window, so Escape still works when the focused button disappears
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !saving) openDialog(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openDialog, saving]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !typed.current && !saving) close();
      }}
    >
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onInput={() => {
          typed.current = true;
        }}
        onKeyDown={trapFocus}
        initial={{ y: 14, opacity: 0.6 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.28, ease: EASE }}
        className={cn(
          "max-h-[92dvh] w-full overflow-y-auto rounded-t-[18px] bg-white p-5 outline-none sm:rounded-[16px] sm:p-6",
          wide ? "max-w-[940px]" : "max-w-[540px]",
          POPOVER_SHADOW,
        )}
      >
        <div
          className={cn(
            "mb-5 flex justify-between",
            icon
              ? "-mx-5 -mt-5 items-center gap-3.5 border-b bg-[linear-gradient(100deg,#ffefdf,#fff8f0_55%,#fff)] px-5 py-3.5 sm:-mx-6 sm:-mt-6 sm:px-6"
              : "items-start gap-4",
          )}
        >
          {icon ? (
            <span
              aria-hidden="true"
              className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-[linear-gradient(160deg,#e0741f,#b9520c)] text-white shadow-[0_8px_16px_-10px_rgba(185,82,12,0.9)] [&>svg]:size-5"
            >
              {icon}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className={cn("font-semibold tracking-[-0.01em]", icon ? "text-[21px] leading-7" : "text-[17px] leading-6")}>
              {title}
            </h2>
            {note ? (
              <p {...(notePerson ? withInitials(note) : {})} className={cn("text-[13.5px] text-foreground/55", icon ? "mt-0.5" : "mt-1")}>
                {note}
              </p>
            ) : null}
          </div>
          {aside}
          <Button variant="ghost" aria-label="Close" onClick={close} className={cn("-mr-2 px-2", !icon && "-mt-1")}>
            <X className="size-4" />
          </Button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

interface DialogFormProps {
  submitLabel: string;
  onSubmit: () => void;
  error?: string;
  disabled?: boolean;
  /** The form is being sent. */
  busy?: boolean;
  /** Sending it ends something, so the button is red. */
  destructive?: boolean;
  /** Fields shown after the error line, just above the buttons. */
  extra?: ReactNode;
  /** The buttons and what is wrong stay in sight while a long form is scrolled. */
  pinned?: boolean;
  children: ReactNode;
}

/** Form body of a pop-up with Cancel and submit buttons. */
export function DialogForm({ submitLabel, onSubmit, error, disabled, busy = false, destructive = false, extra, pinned = false, children }: DialogFormProps) {
  const { openDialog } = useApp();
  return (
    <form
      noValidate
      data-tall={extra ? "" : undefined}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) onSubmit();
      }}
    >
      {children}
      {/* the negative spaces take the foot to the edges of the pop-up, over its padding */}
      <div className={pinned ? "sticky -bottom-5 z-20 -mx-5 -mb-5 flex flex-col gap-3 border-t bg-white px-5 py-3 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6" : "contents"}>
        <p role="alert" className="min-h-0 text-[13px] text-(--st-danger) empty:hidden">
          {error}
        </p>
        {extra}
        <div className={cn("flex flex-wrap justify-end gap-2", !pinned && "mt-1")}>
          <Button onClick={() => openDialog(null)}>Cancel</Button>
          <Button type="submit" variant={destructive ? "destructive" : "primary"} disabled={disabled} busy={busy}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
