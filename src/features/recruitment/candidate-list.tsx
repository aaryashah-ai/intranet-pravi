"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { DataTable, sortRows, type Column, type SortState } from "@/shared/ui/data-table";
import { paginate, Pagination } from "@/shared/ui/pagination";
import { SearchField } from "@/shared/ui/search-field";
import { FOCUS_RING, MUTED } from "@/shared/ui/styles";
import { showCandidate, useOpenCandidate } from "@/shared/lib/candidate-panel";
import { cn } from "@/shared/lib/cn";
import { ago, initials, plural, toneOf } from "@/shared/lib/format";
import { candidateHref, isActive, stepLabel } from "@/shared/lib/stages";
import type { Candidate, Step } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { ActionButtons } from "./action-buttons";
import { StepBadge } from "./badges";
import { factsFor, heldAs, ownerOf } from "./candidate-facts";
import { hasButtons, useActions } from "./use-actions";
import { useOpenNext } from "./use-open-next";

const PAGE_SIZE = 20;
/** Shorter lists need no search box. */
const SEARCH_FROM = 8;
/** For these the button only opens the panel: the resume or feedback is read first, or a form is filled in there. */
const IN_PANEL: Partial<Record<Step, string>> = {
  shortlist_pending: "Review",
  approval_pending: "Review",
  conducted: "Confirm",
  feedback_pending: "Give Feedback",
  feedback_submitted: "Decide",
  on_hold: "Decide",
  offer_sent: "Record Response",
};

interface CandidateListProps {
  candidates: Candidate[];
  /** The step of this list. Left out for everyone on the job. */
  at?: Step;
  /** Everyone here is at that step, so several can be moved together. Otherwise the list names the step. */
  sameStep: boolean;
  /** A button on every row. Left out where people are only looked up. */
  withActions?: boolean;
  empty: string;
}

/** One plain cell. A dash when it is not known. */
const Cell = ({ text }: { text: string | null }) => <span className="block truncate">{text || "–"}</span>;

/** The people at one step of a job. Everything about a person is in the panel that opens beside it. */
export function CandidateList({ candidates, at, sameStep, withActions = sameStep, empty }: CandidateListProps) {
  const { me } = useApp();
  const openId = useOpenCandidate();
  const actionsFor = useActions({ onGiveFeedback: () => {} });
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set<string>());

  const selectable = sameStep && candidates.length > 1 && hasButtons(actionsFor(candidates, true));
  const searchable = candidates.length > SEARCH_FROM;
  const found = candidates.filter((c) =>
    [c.name, c.email, c.phone, c.city, c.degree].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  // only people who are still in the list count as chosen
  const chosen = found.filter((c) => selected.has(c.id));

  /** Ticking anyone but the person who is open slides their panel away. */
  const select = (next: Set<string>) => {
    setSelected(next);
    if (openId && found.some((c) => c.id !== openId && next.has(c.id) !== selected.has(c.id))) showCandidate(null);
  };

  const step: Column<Candidate> = {
    id: "step",
    header: "Step",
    width: 210,
    sortValue: (c) => stepLabel(c.step, c.round),
    cell: (c) => <StepBadge candidate={c} />,
  };
  const owner: Column<Candidate> = {
    id: "owner",
    header: "Owner",
    width: 130,
    sortValue: ownerOf,
    title: (c) => `${heldAs(c)} ${ownerOf(c)}`,
    // two people can share a candidate, so a second line is allowed
    cell: (c) => <span className="line-clamp-2 whitespace-normal">{ownerOf(c)}</span>,
  };
  // what matters at this step, a column each
  const facts = at ? factsFor(at, candidates, me) : [];
  const factColumns: Column<Candidate>[] = facts.map(({ label, width, value }) => ({
    id: label,
    header: label,
    width,
    title: (c) => value(c, me) ?? undefined,
    cell: (c) => <Cell text={value(c, me)} />,
  }));
  const degree: Column<Candidate> = {
    id: "degree",
    header: "Degree",
    width: 160,
    showFrom: "4xl",
    sortValue: (c) => c.degree ?? "",
    title: (c) => c.degree ?? undefined,
    cell: (c) => <Cell text={c.degree} />,
  };
  const city: Column<Candidate> = {
    id: "city",
    header: "City",
    width: 120,
    sortValue: (c) => c.city ?? "",
    title: (c) => c.city ?? undefined,
    cell: (c) => <Cell text={c.city} />,
  };
  const phone: Column<Candidate> = { id: "phone", header: "Number", width: 150, showFrom: "4xl", cell: (c) => <Cell text={c.phone} /> };
  const action: Column<Candidate> = {
    id: "action",
    header: "",
    width: 172,
    cell: (c) => {
      const { main, other } = actionsFor([c]);
      const inPanel = main && IN_PANEL[c.step];
      const act = (!inPanel && (main ?? other)) || { label: inPanel || "Open", onClick: () => showCandidate(c.id) };
      return (
        <span className="flex justify-end">
          <Button
            aria-label={`${act.label}: ${c.name}`}
            onClick={(event) => {
              event.stopPropagation();
              return act.onClick();
            }}
          >
            {act.label}
          </Button>
        </span>
      );
    },
  };
  const columns: Column<Candidate>[] = [
    {
      id: "name",
      header: "Candidate",
      minWidth: 200,
      sortValue: (c) => c.name,
      cell: (c) => (
        <span className="flex items-center gap-3 py-1.5">
          <i className="pv-av" data-tone={toneOf(c.name)} aria-hidden>
            {initials(c.name)}
          </i>
          <span className="min-w-0">
            <Link
              href={candidateHref(c)}
              onClick={(event) => {
                event.stopPropagation();
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                event.preventDefault();
                showCandidate(c.id);
              }}
              className={cn("block truncate rounded-[6px] text-[14.5px] font-semibold hover:text-(--blue)", FOCUS_RING)}
            >
              {c.name}
            </Link>
          </span>
        </span>
      ),
    },
    ...(sameStep ? [] : [step]),
    owner,
    ...factColumns,
    ...(facts.length > 2 ? [] : [city]),
    {
      id: "experience",
      header: "Experience",
      width: 112,
      sortValue: (c) => c.experience ?? -1,
      cell: (c) => <Cell text={c.experience === null ? null : plural(c.experience, "year")} />,
    },
    ...(facts.length > 1 ? [] : [phone]),
    ...(sameStep && !facts.length ? [degree] : []),
    {
      id: "since",
      header: sameStep && candidates.every(isActive) ? "Waiting" : "Since",
      width: 92,
      sortValue: (c) => c.stepSince,
      cell: (c) => <Cell text={ago(c.stepSince)} />,
    },
    ...(withActions ? [action] : []),
  ];
  const sorted = sortRows(found, columns, sort);
  useOpenNext(candidates, sorted);
  const view = paginate(sorted, page, PAGE_SIZE);

  if (!candidates.length) return <p className="pv-empty-list">{empty}</p>;

  return (
    <>
      {searchable ? (
        <div className="pv-tools">
          <SearchField
            value={query}
            onChange={setQuery}
            label="Search Candidates"
            placeholder="Search name, email or city"
            className="min-w-[200px] flex-1 sm:max-w-[300px]"
          />
        </div>
      ) : null}
      <DataTable
        label="Candidates"
        columns={columns}
        rows={view.rows}
        getRowId={(c) => c.id}
        rowName={(c) => c.name}
        sort={sort}
        onSortChange={setSort}
        selected={selectable ? selected : undefined}
        onSelectedChange={selectable ? select : undefined}
        onRowClick={(c) => showCandidate(c.id)}
        activeRowId={openId}
        empty={<span className={MUTED}>No candidates match your search.</span>}
        footer={
          view.pages > 1 ? (
            <>
              <span>{plural(found.length, "candidate")}</span>
              <Pagination page={view.page} pages={view.pages} onPageChange={setPage} />
            </>
          ) : undefined
        }
      />
      {selectable && chosen.length ? (
        <div role="region" aria-label="Selected candidates" className="pv-bulk">
          <span aria-live="polite">{chosen.length} selected</span>
          <ActionButtons actions={actionsFor(chosen, true)} />
          <button type="button" className="pv-link" onClick={() => setSelected(new Set())}>
            Clear
          </button>
        </div>
      ) : null}
    </>
  );
}
