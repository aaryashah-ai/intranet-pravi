"use client";

import { Plus, X } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { inputClass } from "@/shared/ui/field";
import { SaveBar, useDraft } from "@/shared/ui/floating-bar";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { PillGroup } from "@/shared/ui/pill-group";
import { Select } from "@/shared/ui/select";
import { QUESTION_TYPES, ROUND_NAMES, STARTER_QUESTIONS } from "@/shared/config/options";
import { can, isSuperAdmin } from "@/shared/lib/access";
import { newRequestId } from "@/shared/api/client";
import { saveInterviewSettings, saveQuestions } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import type { Question, QuestionType, RoundConfig } from "@/shared/lib/types";
import { errorText, useApp } from "@/shared/store/app-store";
import { SettingsTabs } from "./settings-tabs";

const MAX_QUESTIONS = 20;

/** Editor for the questions interviewers answer in each round. */
export function FeedbackFormsView() {
  const { data } = useApp();
  return (
    <>
      <PageHeader
        title="Feedback forms"
        note="One form for each round. Interviews that are already booked keep the questions they were booked with."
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
  const editQuestion = (index: number, change: Partial<Question>) =>
    setQuestions(questions.map((q, i) => (i === index ? { ...q, ...change } : q)));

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
        <Panel title={`Round ${at + 1}`} footer="Every form also ends with Overall, the verdict and the confidential choice.">
          {questions.map((question, i) => (
            <div key={question.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <input
                aria-label={`Question ${i + 1}`}
                value={question.label}
                placeholder="Question"
                readOnly={!mayEdit}
                className={cn(inputClass(!question.label.trim()), "min-w-[200px] flex-1")}
                onChange={(event) => editQuestion(i, { label: event.target.value })}
              />
              <span className="w-44">
                <Select
                  label={`Answer type of question ${i + 1}`}
                  value={question.type}
                  options={QUESTION_TYPES}
                  onChange={(type) => editQuestion(i, { type: type as QuestionType })}
                />
              </span>
              <Button
                variant="ghost"
                aria-label={`Remove question ${i + 1}`}
                className="px-2"
                onClick={() => setQuestions(questions.filter((_, x) => x !== i))}
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
          <div className="px-4 py-3">
            <Button
              disabled={questions.length >= MAX_QUESTIONS}
              onClick={() => setQuestions([...questions, { id: newRequestId(), label: "", type: "agreement" }])}
            >
              <Plus className="size-4" />
              Add question
            </Button>
          </div>
        </Panel>
      </div>
      <SaveBar state={state} invalid={invalid} noun="question" onSave={save} onDiscard={() => setRounds(saved)} />
    </>
  );
}
