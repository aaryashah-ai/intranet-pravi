"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { LoadState } from "@/shared/ui/load-state";
import { SelectField } from "@/shared/ui/select";
import { decideReview, loadOpenJobs } from "@/shared/api/recruitment";
import type { Candidate } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { useAfterReview } from "../use-after-review";

/** Shortlists a candidate for a different job than the one they applied to. */
export function OtherRoleDialog({ candidate }: { candidate: Candidate }) {
  const { reload } = useApp();
  const afterReview = useAfterReview();
  const { value: jobs, error: loadError, reload: retry } = useLoaded("open-jobs", loadOpenJobs);
  const { busy, error, setError, submit } = useSubmit();
  const [jobId, setJobId] = useState("");
  const others = jobs?.filter((job) => job.id !== candidate.jobId);

  const save = () => {
    const job = others?.find((j) => j.id === jobId);
    if (!job) return setError("Choose a role.");
    void submit(async () => {
      await decideReview(candidate.myReviewId!, "other_role", job.id);
      afterReview(candidate);
      await reload();
    }, `${candidate.name} shortlisted for ${job.title}`);
  };

  return (
    <Dialog title="Shortlist for another role">
      {!others ? (
        <LoadState error={loadError} onRetry={retry} />
      ) : others.length ? (
        <DialogForm submitLabel="Shortlist for this role" error={error} busy={busy} onSubmit={save}>
          <SelectField
            label={`Which role suits ${candidate.name}?`}
            value={jobId}
            onChange={setJobId}
            options={others.map((job) => ({ value: job.id, label: `${job.title}, ${job.location}` }))}
          />
        </DialogForm>
      ) : (
        <p className="text-[14px]">No other job is open right now.</p>
      )}
    </Dialog>
  );
}
