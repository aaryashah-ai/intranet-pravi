"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { can } from "@/shared/lib/access";
import { jobFamilies } from "@/shared/lib/stages";
import { useApp } from "@/shared/store/app-store";
import { JobDialog } from "./dialogs/job-dialog";
import { JobRows } from "./job-rows";

/** Every job. Closed ones are shown on request. */
export function JobsPage() {
  const { data, me, openDialog } = useApp();
  const [showClosed, setShowClosed] = useState(false);
  const mayPost = can(me, "jobs.create");
  const all = jobFamilies(data.jobs);
  const open = all.filter((f) => f.versions.some((job) => job.status !== "closed"));
  const closed = all.length - open.length;
  const shown = showClosed ? all : open;
  return (
    <>
      <div className="pv-jobtop">
        <div>
          <h1>Jobs</h1>
          <div className="acts">
            {closed ? <Button onClick={() => setShowClosed(!showClosed)}>{showClosed ? "Hide closed" : `Show closed (${closed})`}</Button> : null}
            {mayPost ? (
              <Button variant="primary" onClick={() => openDialog(<JobDialog />)}>
                <Plus className="size-4" />
                Post a job
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {shown.length ? (
        <div className="pv-ats one">
          <section aria-label="Jobs">
            <JobRows families={shown} />
          </section>
        </div>
      ) : (
        <EmptyState
          title={closed ? "No open jobs" : "No jobs yet"}
          note={mayPost ? "Post a job to start receiving applications." : "Jobs appear here when a resume or an interview is given to you."}
        />
      )}
    </>
  );
}
