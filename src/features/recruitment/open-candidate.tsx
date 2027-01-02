"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { EmptyState } from "@/shared/ui/empty-state";
import { applicationOfInterview } from "@/shared/api/recruitment";
import { candidateHref } from "@/shared/lib/stages";
import { errorText, useApp } from "@/shared/store/app-store";

/** Notifications and emails link to an application or an interview. Opens the job with that candidate's panel. */
export function OpenCandidate({ applicationId, interviewId }: { applicationId?: string; interviewId?: string }) {
  const { data } = useApp();
  const router = useRouter();
  const [found, setFound] = useState(applicationId);
  const [error, setError] = useState("");
  const candidate = data.candidates.find((c) => c.id === found);
  const href = candidate && candidateHref(candidate);

  useEffect(() => {
    if (!interviewId) return;
    applicationOfInterview(interviewId).then(setFound, (problem: unknown) => setError(errorText(problem)));
  }, [interviewId]);
  useEffect(() => {
    if (href) router.replace(href);
  }, [href, router]);

  if (href || (!found && !error)) return null;
  return (
    <>
      <EmptyState
        title="This Candidate Is Not in Your List"
        note={error || "The task may be done, or it was given to someone else."}
      />
      <p className="mt-4 text-center">
        <Link href="/recruitment/jobs" className="pv-link">
          See All Jobs
        </Link>
      </p>
    </>
  );
}
