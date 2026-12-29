"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { useEffect, useRef } from "react";
import { Button } from "@/shared/ui/button";
import { JOB_STATUSES } from "@/shared/config/options";
import { can, isStaff } from "@/shared/lib/access";
import { useOpenCandidate } from "@/shared/lib/candidate-panel";
import { nameOf } from "@/shared/lib/people";
import { candidatesForJob } from "@/shared/lib/selectors";
import {
  ALL_STAGES,
  candidatesAt,
  jobHref,
  ROUNDS,
  stageSummaries,
  type JobStage,
} from "@/shared/lib/stages";
import { useApp } from "@/shared/store/app-store";
import { CandidateList } from "./candidate-list";
import { CandidatePanel } from "./candidate-panel";
import { ImportDialog } from "./dialogs/import-dialog";
import { JobDialog } from "./dialogs/job-dialog";
import { PostingChips } from "./posting-chips";

function emptyText(stageId: string, stages: JobStage[]) {
  if (stageId === ALL_STAGES) return "Nobody has applied yet.";
  if (stageId === ROUNDS) return "Nobody is in an interview round right now.";
  return `Nobody is at ${stages.find((s) => s.id === stageId)!.label} right now.`;
}

/** One job: its stages across the top, then the candidates at the chosen stage. */
export function JobPage({ jobId, stage }: { jobId: string; stage: string }) {
  const { data, me, openDialog } = useApp();
  const router = useRouter();
  const openId = useOpenCandidate();
  const mayEdit = can(me, "jobs.manage");
  const job = data.jobs.find((j) => j.id === jobId);
  const stages = job ? stageSummaries(data, me, job) : [];
  const isKnown = stage === ALL_STAGES || stages.some((s) => s.id === stage);

  useEffect(() => {
    if (!job) router.replace("/recruitment/jobs");
    else if (!isKnown) router.replace(jobHref(job.id));
  }, [job, isKnown, router]);
  if (!job || !isKnown) return null;

  const everyone = candidatesForJob(data, job.id);
  const open = everyone.find((c) => c.id === openId);
  const facts = [
    [job.department, job.location].filter(Boolean).join(", "),
    job.managerId ? `Hiring manager: ${nameOf(job.managerId)}` : "",
    job.status === "open" ? "" : (JOB_STATUSES.find((s) => s.value === job.status)?.label ?? ""),
  ];

  return (
    <>
      <div className="pv-jobtop">
        <Link href="/recruitment/jobs" className="pv-back">
          ← All jobs
        </Link>
        <div>
          <div>
            <h1>{job.title}</h1>
            <p>{facts.filter(Boolean).join(" · ")}</p>
          </div>
          {mayEdit ? (
            <div className="acts">
              <PostingChips job={job} />
              <Button onClick={() => openDialog(<JobDialog job={job} />)}>Edit job</Button>
              {isStaff(me) ? <Button onClick={() => openDialog(<ImportDialog job={job} />)}>Import candidates</Button> : null}
            </div>
          ) : null}
        </div>
      </div>
      <StageTabs
        jobId={job.id}
        current={stage}
        stages={[{ id: ALL_STAGES, label: "Everyone", count: everyone.length, todo: null }, ...stages]}
      />
      <CandidateList
        key={stage}
        stage={stage}
        candidates={stage === ALL_STAGES ? everyone : candidatesAt(everyone, stage)}
        empty={emptyText(stage, stages)}
      />
      <AnimatePresence>{open ? <CandidatePanel candidate={open} /> : null}</AnimatePresence>
    </>
  );
}

interface StageTabsProps {
  jobId: string;
  current: string;
  stages: (JobStage & { count: number; todo: string | null })[];
}

function StageTabs({ jobId, current, stages }: StageTabsProps) {
  const strip = useRef<HTMLElement>(null);
  // on small screens the strip scrolls sideways, so bring the open stage into view
  useEffect(() => {
    const tab = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (tab && strip.current) strip.current.scrollLeft = tab.offsetLeft - strip.current.clientWidth / 2 + tab.offsetWidth / 2;
  }, [current]);
  return (
    <nav ref={strip} aria-label="Stages" className="pv-strip">
      {stages.map((stage) => (
        <Link
          key={stage.id}
          href={jobHref(jobId, stage.id)}
          scroll={false}
          aria-current={stage.id === current ? "page" : undefined}
          data-empty={stage.count ? undefined : ""}
        >
          <strong>{stage.count}</strong>
          <span>{stage.label}</span>
          {stage.todo ? <em>{stage.todo}</em> : null}
        </Link>
      ))}
    </nav>
  );
}
