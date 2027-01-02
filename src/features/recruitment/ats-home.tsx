"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { jobFamilies } from "@/shared/lib/stages";
import { useApp } from "@/shared/store/app-store";
import { JobDialog } from "./dialogs/job-dialog";
import { JobRows } from "./job-rows";
import { TodoPanel } from "./todo-panel";

/** First page of the ATS: the jobs on the left, and this person's work on the right. */
export function AtsHome() {
  const { data, me, openDialog } = useApp();
  const families = jobFamilies(data.jobs).filter((f) => f.versions.some((job) => job.status !== "closed"));
  const mayPost = can(me, "jobs.create");
  return (
    <div className="pv-overview">
      <h1 className="sr-only">ATS</h1>
      {isSuperAdmin(me) ? <SetUpNote /> : null}
      <div className="pv-ats">
        <section aria-labelledby="ats-jobs">
          <header>
            <h2 id="ats-jobs">Jobs</h2>
            {mayPost ? (
              <Button variant="primary" onClick={() => openDialog(<JobDialog />)}>
                <Plus className="size-4" />
                Post a Job
              </Button>
            ) : null}
          </header>
          {families.length ? (
            <JobRows families={families} />
          ) : (
            <p className="none">{mayPost ? "No jobs yet." : "Nothing is assigned to you yet."}</p>
          )}
          <footer>
            <Link href="/recruitment/jobs" className="pv-link">
              All Jobs
            </Link>
          </footer>
        </section>
        <TodoPanel />
      </div>
    </div>
  );
}

/** What a new intranet still needs before candidates can move through it. */
function SetUpNote() {
  const { data } = useApp();
  const missing = [
    !data.reviewers.length && { text: "Choose which managers may review resumes", href: "/people" },
    !data.config.rounds.length && { text: "Set up the feedback forms", href: "/recruitment/feedback-forms" },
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
              Open
            </Link>
          </span>
        </div>
      ))}
    </section>
  );
}
