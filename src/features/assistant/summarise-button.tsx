"use client";

import { Sparkles } from "lucide-react";
import type { SummaryKind } from "@/shared/api/assistant";
import { useAssistant } from "./assistant-provider";

const LABELS: Record<SummaryKind, string> = {
  candidate: "Summarise",
  round: "Summarise Feedback",
  rounds: "Summarise Feedback",
  prepare: "Prepare Me",
};

/** Asks for a summary of one candidate. Not there for people without the assistant. */
export function SummariseButton({ applicationId, kind }: { applicationId: string; kind: SummaryKind }) {
  const { status, summarise, step } = useAssistant();
  if (!status?.enabled) return null;
  return (
    <button type="button" className="pv-ask-sum" disabled={step !== null} onClick={() => summarise(applicationId, kind)}>
      <Sparkles aria-hidden className="size-3.5" />
      {LABELS[kind]}
    </button>
  );
}
