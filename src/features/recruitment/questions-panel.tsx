import { Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { newRequestId } from "@/shared/api/client";
import { QUESTION_TYPES } from "@/shared/config/options";
import { cn } from "@/shared/lib/cn";
import type { Question, QuestionType } from "@/shared/lib/types";
import { Button } from "@/shared/ui/button";
import { inputClass } from "@/shared/ui/field";
import { Panel } from "@/shared/ui/panel";
import { Select } from "@/shared/ui/select";

const MAX_QUESTIONS = 20;

interface QuestionsPanelProps {
  title: string;
  description?: string;
  action?: ReactNode;
  questions: Question[];
  readOnly?: boolean;
  onChange: (questions: Question[]) => void;
}

/** The questions of one feedback form, to change, remove and add. */
export function QuestionsPanel({ title, description, action, questions, readOnly = false, onChange }: QuestionsPanelProps) {
  const edit = (index: number, change: Partial<Question>) => onChange(questions.map((q, i) => (i === index ? { ...q, ...change } : q)));
  return (
    <Panel
      title={title}
      description={description}
      action={action}
      footer="Every form also ends with Overall, the verdict and the confidential choice."
    >
      {questions.map((question, i) => (
        <div key={question.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
          <input
            aria-label={`Question ${i + 1}`}
            value={question.label}
            placeholder="Question"
            readOnly={readOnly}
            className={cn(inputClass(!question.label.trim()), "min-w-[200px] flex-1")}
            onChange={(event) => edit(i, { label: event.target.value })}
          />
          <span className="w-44">
            <Select
              label={`Answer type of question ${i + 1}`}
              value={question.type}
              options={QUESTION_TYPES}
              onChange={(type) => edit(i, { type: type as QuestionType })}
            />
          </span>
          <Button
            variant="ghost"
            aria-label={`Remove question ${i + 1}`}
            className="px-2"
            onClick={() => onChange(questions.filter((_, x) => x !== i))}
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <div className="px-4 py-3">
        <Button
          disabled={questions.length >= MAX_QUESTIONS}
          onClick={() => onChange([...questions, { id: newRequestId(), label: "", type: "agreement" }])}
        >
          <Plus className="size-4" />
          Add Question
        </Button>
      </div>
    </Panel>
  );
}
