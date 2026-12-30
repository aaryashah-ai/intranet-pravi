"use client";

import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { JOB_STATUSES } from "@/shared/config/options";
import { cn } from "@/shared/lib/cn";
import { plural } from "@/shared/lib/format";
import { candidatesForJob } from "@/shared/lib/selectors";
import { isActive, jobDates, jobHref, type JobFamily } from "@/shared/lib/stages";
import type { AppData, Job } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { moveMenuFocus, useAnchoredPosition, useIsClient, useOutsidePress } from "@/shared/ui/popover";
import { EASE, POPOVER_SHADOW } from "@/shared/ui/styles";

const activeIn = (data: AppData, job: Job) => candidatesForJob(data, job.id).filter(isActive).length;
const statusOf = (job: Job) => JOB_STATUSES.find((s) => s.value === job.status)!.label;

/** Jobs under each other. One version opens at once, several are listed first. */
export function JobRows({ families }: { families: JobFamily[] }) {
  return (
    <ul className="pv-rows">
      {families.map((family) => (
        <li key={family.id}>{family.versions.length === 1 ? <OneVersion job={family.versions[0]} /> : <Versions family={family} />}</li>
      ))}
    </ul>
  );
}

/** The dates of several versions are in their list. */
function RowText({ job, active, dates = true }: { job: Job; active: number; dates?: boolean }) {
  return (
    <>
      <span>
        <b>{job.title}</b>
        <small>
          {[job.department, job.location, job.status === "open" ? "" : statusOf(job), dates && jobDates(job)].filter(Boolean).join(" · ")}
        </small>
      </span>
      <em>{active} active</em>
    </>
  );
}

function OneVersion({ job }: { job: Job }) {
  const { data } = useApp();
  return (
    <Link href={jobHref(job.id)}>
      <RowText job={job} active={activeIn(data, job)} />
    </Link>
  );
}

/** Time to move the mouse from the row to the list. */
const CLOSE_AFTER_MS = 200;

/** Lists the versions when the mouse rests on the job. A tap or the keyboard opens the same list. */
function Versions({ family: { versions } }: { family: JobFamily }) {
  const { data } = useApp();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const isClient = useIsClient();
  const latest = versions[0];

  useAnchoredPosition(open, button, list, { minWidth: 360, alignEnd: true });
  useOutsidePress(open, [button, list], () => setOpen(false));
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const hover = {
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      window.clearTimeout(timer.current);
      setOpen(true);
    },
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType === "mouse") timer.current = window.setTimeout(() => setOpen(false), CLOSE_AFTER_MS);
    },
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        {...hover}
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => list.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true }));
        }}
      >
        <RowText job={latest} dates={false} active={versions.reduce((sum, job) => sum + activeIn(data, job), 0)} />
        <i>
          {plural(versions.length, "version")}
          <ChevronDown aria-hidden className="size-3.5" />
        </i>
      </button>
      {isClient
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={list}
                  role="menu"
                  aria-label={`Versions of ${latest.title}`}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE } }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  {...hover}
                  onKeyDown={(event) => {
                    if (moveMenuFocus(event)) return;
                    if (event.key === "Tab" || event.key === "Escape") {
                      setOpen(false);
                      button.current?.focus({ preventScroll: true });
                    }
                  }}
                  className={cn("pv-versions", POPOVER_SHADOW)}
                >
                  {versions.map((job) => (
                    <Link key={job.id} role="menuitem" href={jobHref(job.id)}>
                      <b>
                        Version {job.versionNo}
                        <small>{jobDates(job)}</small>
                      </b>
                      <span data-open={job.status === "open" ? "" : undefined}>{statusOf(job)}</span>
                      <em>{activeIn(data, job)} active</em>
                    </Link>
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
