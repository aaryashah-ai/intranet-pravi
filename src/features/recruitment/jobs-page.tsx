"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import { JOB_STATUSES } from "@/shared/config/options";
import { can, isStaff, isSuperAdmin } from "@/shared/lib/access";
import { plural } from "@/shared/lib/format";
import { candidatesForJob, requestsToDecide } from "@/shared/lib/selectors";
import { isActive, jobHref, stageSummaries } from "@/shared/lib/stages";
import type { Job } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { JobDialog } from "./dialogs/job-dialog";
import { PostingChips } from "./posting-chips";

/** Every job with the number of candidates at each stage. */
export function JobsPage() {
  const { data, me, openDialog } = useApp();
  const [showClosed, setShowClosed] = useState(false);
  const mayPost = can(me, "jobs.manage");
  const closed = data.jobs.filter((job) => job.status === "closed");
  const jobs = showClosed ? data.jobs : data.jobs.filter((job) => job.status !== "closed");
  return (
    <>
      <PageHeader
        title="Jobs"
        note={
          isStaff(me)
            ? "Open a job to see its stages and candidates."
            : "Only the jobs and candidates assigned to you. Open a stage to see who is there."
        }
      >
        {closed.length ? (
          <Button onClick={() => setShowClosed(!showClosed)}>
            {showClosed ? "Hide closed jobs" : `Show closed jobs (${closed.length})`}
          </Button>
        ) : null}
        {mayPost ? (
          <Button variant="primary" onClick={() => openDialog(<JobDialog />)}>
            <Plus className="size-4" />
            Post a job
          </Button>
        ) : null}
      </PageHeader>
      {isSuperAdmin(me) ? <SetUpNote /> : null}
      {jobs.length ? (
        <div className="pv-joblist">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={closed.length ? "No open jobs" : "No jobs yet"}
          note={mayPost ? "Post a job to start receiving applications." : "Jobs appear here when HR gives you a resume or an interview."}
        />
      )}
    </>
  );
}

/** What a new intranet still needs before candidates can move through it. */
function SetUpNote() {
  const { data } = useApp();
  const missing = [
    !data.config.mainReviewerId && { text: "Choose who reviews new resumes", href: "/recruitment/settings" },
    !data.config.rounds.length && { text: "Set up the interview rounds", href: "/recruitment/feedback-forms" },
  ].filter((item) => !!item);
  if (!missing.length) return null;
  return (
    <section className="pv-requests" aria-label="Finish setting up">
      {missing.map(({ text, href }) => (
        <div key={href}>
          <p>
            <b>{text}</b>
            Candidates cannot move on until this is done.
          </p>
          <span>
            <Link href={href} className="pv-link">
              Open settings
            </Link>
          </span>
        </div>
      ))}
    </section>
  );
}

function JobCard({ job }: { job: Job }) {
  const { data, me } = useApp();
  const staff = isStaff(me);
  const everyone = candidatesForJob(data, job.id);
  const stages = stageSummaries(data, me, job);
  const requests = requestsToDecide(data, me, job.id);
  const status = job.status === "open" ? null : JOB_STATUSES.find((s) => s.value === job.status)?.label;
  return (
    <article className="pv-job">
      <div className="pv-job-head">
        <div>
          <h3>
            <Link href={jobHref(job.id)}>{job.title}</Link>
          </h3>
          <p>
            {[job.department, job.location].filter(Boolean).join(", ")}.{status ? ` ${status}.` : ""}{" "}
            {staff
              ? plural(everyone.filter(isActive).length, "active candidate")
              : `${plural(everyone.length, "candidate")} assigned to you`}
            {requests ? <em>{plural(requests, "request")} to decide</em> : null}
          </p>
        </div>
        {can(me, "jobs.manage") ? <PostingChips job={job} /> : null}
      </div>
      <ul className="pv-steps" style={{ "--steps": Math.max(stages.length, 6) } as React.CSSProperties}>
        {stages.map((stage) => (
          <li key={stage.id}>
            <Link href={jobHref(job.id, stage.id)} data-empty={stage.count ? undefined : ""}>
              <strong>{stage.count}</strong>
              <span>{stage.label}</span>
              {stage.todo ? <em>{stage.todo}</em> : null}
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
