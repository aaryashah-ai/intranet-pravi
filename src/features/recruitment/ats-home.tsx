"use client";

import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { nameOf } from "@/shared/lib/people";
import { accessRequests } from "@/shared/lib/selectors";
import { candidateHref, jobFamilies } from "@/shared/lib/stages";
import { useApp } from "@/shared/store/app-store";
import { JobDialog } from "./dialogs/job-dialog";
import { JobRows } from "./job-rows";
import { todoHref, todoTime, todoTitle } from "./todo-text";

/** First page of the ATS: the jobs on the left, and this person's work on the right. */
export function AtsHome() {
  const { data, me, openDialog } = useApp();
  const families = jobFamilies(data.jobs).filter((f) => f.versions.some((job) => job.status !== "closed"));
  const mayPost = can(me, "jobs.manage");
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
                Post a job
              </Button>
            ) : null}
          </header>
          {families.length ? (
            <JobRows families={families} />
          ) : (
            <p className="none">{mayPost ? "No jobs yet." : "Nothing is assigned to you."}</p>
          )}
          <footer>
            <Link href="/recruitment/jobs" className="pv-link">
              All jobs
            </Link>
          </footer>
        </section>
        <section aria-labelledby="ats-todo">
          <header>
            <h2 id="ats-todo">To-do</h2>
          </header>
          <TodoList />
        </section>
      </div>
    </div>
  );
}

interface Line {
  key: string;
  href: string;
  title: string;
  job: string;
  time?: string;
}

function TodoList() {
  const { data, me } = useApp();
  const lines: Line[] = data.todo.map((todo) => ({
    key: [todo.kind, todo.jobId, todo.step, todo.round, todo.interviewId].join(),
    href: todoHref(todo),
    title: todoTitle(todo),
    job: !todo.jobId && todo.count > 1 ? "New joiners" : todo.versions > 1 ? `${todo.jobTitle}, version ${todo.versionNo}` : todo.jobTitle,
    time: todoTime(todo),
  }));
  if (can(me, "feedback.confidential")) {
    for (const { candidate, round, who } of data.jobs.flatMap((job) => accessRequests(data, job.id))) {
      lines.push({
        key: `access-${round.id}-${who}`,
        href: candidateHref(candidate),
        title: `${nameOf(who)} asks to read feedback on ${candidate.name}`,
        job: candidate.jobTitle,
      });
    }
  }
  if (!lines.length) return <p className="none">Nothing to do right now.</p>;
  return (
    <ul className="pv-rows">
      {lines.map((line) => (
        <li key={line.key}>
          <Link href={line.href}>
            <span>
              <b>{line.title}</b>
              <small>{line.job}</small>
            </span>
            {line.time ? <em>{line.time}</em> : null}
            <ChevronRight aria-hidden className="size-4 opacity-40" />
          </Link>
        </li>
      ))}
    </ul>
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
