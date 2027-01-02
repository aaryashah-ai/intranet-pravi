"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { inputClass } from "@/shared/ui/field";
import { assignReviews } from "@/shared/api/recruitment";
import { cn } from "@/shared/lib/cn";
import { plural } from "@/shared/lib/format";
import { nameOf } from "@/shared/lib/people";
import type { AppData, Candidate, PersonId } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { PeopleChecklist } from "./people-checklist";
import { PersonField } from "./person-field";

interface AssignProps {
  candidates: Candidate[];
}

export const NO_REVIEWERS = "Nobody can review resumes yet. Allow a manager to under IAM Permissions.";

/** The manager of the job these people applied to, when they may review. */
export const managerOf = ({ jobs, reviewers }: AppData, { jobId }: Candidate) => {
  const id = jobs.find((j) => j.id === jobId)?.managerId;
  return id && reviewers.includes(id) ? id : null;
};

/** Says when some of these resumes will be taken from the person who has them now. */
function MoveNote({ candidates }: AssignProps) {
  const taken = candidates.filter((c) => c.reviewerId);
  if (!taken.length) return null;
  const from = [...new Set(taken.map((c) => nameOf(c.reviewerId!)))].join(" and ");
  return (
    <p className="text-[13.5px] text-foreground/60">
      {candidates.length === 1 ? `${from} has this resume now.` : `${plural(taken.length, "resume")} already with ${from} may move.`}
    </p>
  );
}

/** Gives one or more resumes to a reviewer to shortlist: the manager of the job, unless HR picks someone else. */
export function AssignDialog({ candidates }: AssignProps) {
  const { data, reload } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const one = candidates.length === 1 ? candidates[0] : null;
  const options = data.reviewers.filter((id) => id !== one?.reviewerId);
  const [reviewer, setReviewer] = useState(() => options.find((id) => id === managerOf(data, candidates[0])) ?? "");

  const save = () => {
    if (!reviewer) return setError("Choose a reviewer.");
    const shares = [{ reviewer_id: reviewer, application_ids: candidates.map((c) => c.id) }];
    void submit(async () => {
      await assignReviews(requestId(shares), shares);
      await reload(candidates.map((c) => c.id));
    }, `${one ? one.name : plural(candidates.length, "resume")} sent to ${nameOf(reviewer)}`);
  };

  return (
    <Dialog title={candidates[0].reviewerId ? "Change Reviewer" : "Assign Reviewer"} note={one ? one.name : plural(candidates.length, "candidate")}>
      {options.length ? (
        <DialogForm submitLabel="Assign" error={error} busy={busy} onSubmit={save}>
          <PersonField label="Reviewer" required value={reviewer} onChange={setReviewer} people={options} />
          <MoveNote candidates={candidates} />
        </DialogForm>
      ) : (
        <p className="text-[14px]">{data.reviewers.length ? "Nobody else can review resumes." : NO_REVIEWERS}</p>
      )}
    </Dialog>
  );
}

/** A number of resumes someone typed for one reviewer. */
interface Fixed {
  id: PersonId;
  count: number;
}
const sumOf = (fixed: Fixed[]) => fixed.reduce((sum, f) => sum + f.count, 0);

/** How many resumes each reviewer gets: the typed numbers, and an even share of the rest for everyone else. */
function countsOf(total: number, reviewers: PersonId[], fixed: Fixed[]) {
  const others = reviewers.filter((id) => !fixed.some((f) => f.id === id));
  const left = total - sumOf(fixed);
  return new Map(
    reviewers.map((id) => {
      const place = others.indexOf(id);
      const typed = fixed.find((f) => f.id === id)?.count ?? 0;
      return [id, place === -1 ? typed : Math.floor(left / others.length) + (place < left % others.length ? 1 : 0)];
    }),
  );
}

/** Deals the resumes out in turns until everyone has their number. */
function deal(candidates: Candidate[], counts: Map<PersonId, number>) {
  const shares = [...counts].map(([reviewer_id, count]) => ({ reviewer_id, count, application_ids: [] as string[] }));
  let turn = 0;
  for (const { id } of candidates) {
    while (shares[turn % shares.length].application_ids.length >= shares[turn % shares.length].count) turn++;
    shares[turn++ % shares.length].application_ids.push(id);
  }
  return shares.map(({ reviewer_id, application_ids }) => ({ reviewer_id, application_ids }));
}

/** Shares resumes between the chosen reviewers: evenly, or by the numbers typed next to them. */
export function SplitDialog({ candidates }: AssignProps) {
  const { data, reload } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [reviewers, setReviewers] = useState<PersonId[]>(() => {
    const manager = managerOf(data, candidates[0]);
    return manager ? [manager] : [];
  });
  // the oldest typed number comes first
  const [fixed, setFixed] = useState<Fixed[]>([]);
  const total = candidates.length;
  const counts = countsOf(total, reviewers, fixed);

  const choose = (ids: PersonId[]) => {
    setError("");
    setReviewers(ids);
    // typed numbers stay while there is still at least one resume for everyone else
    const kept = fixed.filter((f) => ids.includes(f.id));
    const others = ids.length - kept.length;
    setFixed(others && sumOf(kept) + others <= total ? kept : []);
  };
  /** The typed numbers of the others, leaving at least one person who takes up the difference. */
  const besides = (id: PersonId) => {
    const others = fixed.filter((f) => f.id !== id);
    return others.length === reviewers.length - 1 ? others.slice(1) : others;
  };
  const mostFor = (id: PersonId) => total - sumOf(besides(id)) - (reviewers.length - 1 - besides(id).length);

  const save = () => {
    if (reviewers.length < 2) return setError("Choose at least two people.");
    const shares = deal(candidates, counts);
    void submit(async () => {
      await assignReviews(requestId(shares), shares);
      await reload(candidates.map((c) => c.id));
    }, `${plural(total, "resume")} distributed between ${plural(shares.length, "person", "people")}`);
  };

  return (
    <Dialog title="Distribute Resumes" note={plural(total, "resume")}>
      {data.reviewers.length ? (
        <DialogForm submitLabel="Distribute" error={error} busy={busy} onSubmit={save}>
          <PeopleChecklist
            people={data.reviewers}
            selected={reviewers}
            onChange={choose}
            max={total}
            maxNote={`There are only ${plural(total, "resume")} to give out`}
            detail={(id) =>
              reviewers.length > 1 && reviewers.includes(id) ? (
                <CountField
                  label={`Resumes for ${nameOf(id)}`}
                  value={counts.get(id) ?? 0}
                  max={mostFor(id)}
                  onChange={(count) => setFixed([...besides(id), { id, count }])}
                />
              ) : null
            }
          />
          <div className="flex min-h-6 items-center justify-between gap-3 text-[13.5px] text-foreground/60">
            <span aria-live="polite">
              {reviewers.length >= total
                ? `${plural(total, "resume")}, so at most ${plural(total, "person", "people")}.`
                : "Type a number to give someone more or less. The others share the rest."}
            </span>
            {fixed.length ? (
              <button type="button" className="shrink-0 cursor-pointer font-medium text-(--blue)" onClick={() => setFixed([])}>
                Distribute Evenly
              </button>
            ) : null}
          </div>
          <MoveNote candidates={candidates} />
        </DialogForm>
      ) : (
        <p className="text-[14px]">{NO_REVIEWERS}</p>
      )}
    </Dialog>
  );
}

/** Number box that stays between 1 and max. It may be empty while someone types. */
function CountField({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (value: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={max}
      aria-label={label}
      title={`1 to ${max}`}
      value={text ?? value}
      placeholder={String(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const typed = Math.floor(Number(event.target.value));
        if (!(typed >= 1)) return setText("");
        const count = Math.min(typed, max);
        setText(String(count));
        onChange(count);
      }}
      onBlur={() => setText(null)}
      className={cn(inputClass(), "ml-auto text-center")}
      style={{ width: 76 }}
    />
  );
}
