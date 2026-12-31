"use client";

import { useCallback, useState } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { PageHeader } from "@/shared/ui/page-header";
import { PillGroup } from "@/shared/ui/pill-group";
import { ROUND_NAMES, STARTER_QUESTIONS } from "@/shared/config/options";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { newRequestId } from "@/shared/api/client";
import { saveInterviewSettings, saveQuestions } from "@/shared/api/recruitment";
import type { Question, RoundConfig } from "@/shared/lib/types";
import { errorText, useApp } from "@/shared/store/app-store";
import { QuestionsPanel } from "./questions-panel";
import { SettingsTabs } from "./settings-tabs";

/** The form a job starts with. Each job can change its own under its settings. */
export function FeedbackFormsView() {
  const { data } = useApp();
  return (
    <>
      <PageHeader
        title="Standard feedback form"
        note="Jobs use this until they get their own questions, with the settings icon inside the job. Interviews that are already booked keep theirs."
      />
      <SettingsTabs />
      {data.config.rounds.length ? <FormsEditor saved={data.config.rounds} /> : <SetUpRounds />}
    </>
  );
}

/** Interviews cannot be booked until the rounds exist. Only a super admin creates them. */
function SetUpRounds() {
  const { data, me, run, reload } = useApp();
  const [busy, setBusy] = useState(false);
  if (!isSuperAdmin(me)) {
    return <EmptyState title="No interview rounds yet" note="A super admin sets them up before the first interview." />;
  }
  const create = async () => {
    setBusy(true);
    const rounds = ROUND_NAMES.map((name) => ({
      name,
      questions: STARTER_QUESTIONS.map((question): Question => ({ ...question, id: newRequestId() })),
    }));
    await run(async () => {
      await saveInterviewSettings({ rounds, reminderTime: data.config.reminderTime });
      await reload();
    }, "Rounds are ready");
    setBusy(false);
  };
  return (
    <>
      <EmptyState
        title="Set up the interview rounds"
        note={`Creates ${ROUND_NAMES.join(", ")} for every job, each with ${STARTER_QUESTIONS.length} questions you can change.`}
      />
      <div className="mt-4 text-center">
        <Button variant="primary" busy={busy} onClick={() => void create()}>
          Create the rounds
        </Button>
      </div>
    </>
  );
}

function FormsEditor({ saved }: { saved: RoundConfig[] }) {
  const { me, toast, reload } = useApp();
  const [rounds, setRounds] = useState(saved);
  const [selected, setSelected] = useState("0");
  const at = Math.min(Number(selected), rounds.length - 1);
  const { questions } = rounds[at];
  const mayEdit = can(me, "forms.edit");

  const setQuestions = (next: Question[]) =>
    setRounds(rounds.map((round, i) => (i === at ? { ...round, questions: next } : round)));

  const onSave = useCallback(
    async (draft: RoundConfig[]) => {
      try {
        for (const [i, round] of draft.entries()) {
          if (JSON.stringify(round) !== JSON.stringify(saved[i])) await saveQuestions(i + 1, round.questions);
        }
        await reload();
      } catch (problem) {
        toast(errorText(problem), { durationMs: 7000 });
        throw problem;
      }
    },
    [saved, reload, toast],
  );
  const { state, save } = useDraft(saved, rounds, onSave);
  const invalid = rounds.flatMap((r) => r.questions).filter((q) => !q.label.trim()).length;

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="overflow-x-auto">
          <PillGroup
            label="Round"
            value={String(at)}
            onChange={setSelected}
            options={rounds.map((_, i) => ({ value: String(i), label: `Round ${i + 1}` }))}
          />
        </div>
        <QuestionsPanel title={`Round ${at + 1}`} questions={questions} readOnly={!mayEdit} onChange={setQuestions} />
      </div>
      <SaveBar state={state} invalid={invalid} noun="question" onSave={save} onDiscard={() => setRounds(saved)} />
    </>
  );
}
