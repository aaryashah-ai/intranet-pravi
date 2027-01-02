"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { dropJobForm, loadJobForms, saveJobForm } from "@/shared/api/recruitment";
import { can } from "@/shared/lib/access";
import { jobHref } from "@/shared/lib/stages";
import type { JobRoundForm } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { errorText, useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { PillGroup } from "@/shared/ui/pill-group";
import { QuestionsPanel } from "./questions-panel";

/** Settings of one job: the questions its interviewers answer. No other job changes. */
export function JobFormsPage({ jobId }: { jobId: string }) {
  const { data, me } = useApp();
  const router = useRouter();
  const job = data.jobs.find((j) => j.id === jobId);
  const allowed = !!job && can(me, "feedback_forms.update");
  useEffect(() => {
    if (!allowed) router.replace(job ? jobHref(jobId) : "/recruitment/jobs");
  }, [allowed, job, jobId, router]);
  if (!allowed) return null;
  return (
    <>
      <Link href={jobHref(jobId)} className="pv-back">
        ← {job.title}
      </Link>
      <PageHeader
        title="Feedback Forms"
        note="Only for this job. Interviews that are already booked keep the questions they were booked with."
      />
      <Loaded key={jobId} jobId={jobId} />
    </>
  );
}

function Loaded({ jobId }: { jobId: string }) {
  const { value, error, reload } = useLoaded(jobId, () => loadJobForms(jobId));
  if (!value) return <LoadState error={error} onRetry={reload} />;
  if (!value.length) {
    return <EmptyState title="No Interview Rounds Yet" note="A super admin sets them up under Standard Feedback Form first." />;
  }
  return <Editor jobId={jobId} loaded={value} />;
}

function Editor({ jobId, loaded }: { jobId: string; loaded: JobRoundForm[] }) {
  const { toast, run, openDialog } = useApp();
  const [saved, setSaved] = useState(loaded);
  const [rounds, setRounds] = useState(loaded);
  const [at, setAt] = useState(0);
  const round = rounds[at];

  const onSave = useCallback(
    async (draft: JobRoundForm[]) => {
      try {
        let latest = saved;
        for (const [i, { questions }] of draft.entries()) {
          if (JSON.stringify(questions) !== JSON.stringify(saved[i].questions)) latest = await saveJobForm(jobId, i + 1, questions);
        }
        setSaved(latest);
        setRounds(latest);
      } catch (problem) {
        toast(errorText(problem), { kind: "error" });
        throw problem;
      }
    },
    [jobId, saved, toast],
  );
  const { state, save } = useDraft(saved, rounds, onSave);
  const invalid = rounds.flatMap((r) => r.questions).filter((q) => !q.label.trim()).length;

  const reset = () =>
    openDialog(
      <ConfirmDialog
        title={`Use the Standard Form for Round ${at + 1}?`}
        note="The questions written for this job are removed. Interviews that are already booked keep theirs."
        confirmLabel="Use Standard Form"
        onConfirm={() =>
          run(async () => {
            const latest = await dropJobForm(jobId, at + 1);
            setSaved(latest);
            // what is being changed in the other rounds stays
            setRounds((now) => now.map((r, i) => (i === at ? latest[i] : r)));
          }, "This round uses the standard form")
        }
      />,
    );

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="overflow-x-auto">
          <PillGroup
            label="Round"
            value={String(at)}
            onChange={(value) => setAt(Number(value))}
            options={rounds.map((_, i) => ({ value: String(i), label: `Round ${i + 1}` }))}
          />
        </div>
        <QuestionsPanel
          title={`Round ${at + 1}`}
          description={
            round.own ? "This job has its own questions for this round." : "Uses the standard form. Change anything to give this job its own."
          }
          action={saved[at].own ? <Button onClick={reset}>Use Standard Form</Button> : null}
          questions={round.questions}
          onChange={(questions) => setRounds(rounds.map((r, i) => (i === at ? { ...r, questions } : r)))}
        />
      </div>
      <SaveBar state={state} invalid={invalid} noun="question" onSave={save} onDiscard={() => setRounds(saved)} />
    </>
  );
}
