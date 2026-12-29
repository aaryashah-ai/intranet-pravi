"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { setAccess } from "@/shared/api/recruitment";
import { managersOf, sharedWith } from "@/shared/lib/selectors";
import type { Candidate, Round } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { PeopleChecklist } from "./people-checklist";

/** HR picks which managers may read one round's confidential feedback. */
export function ShareDialog({ candidate, round }: { candidate: Candidate; round: Round }) {
  const { data, reloadCandidate } = useApp();
  const { busy, error, submit } = useSubmit();
  const before = sharedWith(round);
  const [selected, setSelected] = useState(before);
  // the interviewers can always read it
  const people = managersOf(data, candidate).filter((id) => !round.interviewerIds.includes(id));

  const save = () =>
    void submit(async () => {
      for (const id of people) {
        if (selected.includes(id) !== before.includes(id)) {
          await setAccess(round, id, selected.includes(id) ? "granted" : "withdrawn");
        }
      }
      await reloadCandidate(candidate.id);
    }, "Access saved");

  return (
    <Dialog title="Who else may read it?" note={`${candidate.name}, round ${round.number}. This covers this one feedback only.`}>
      {people.length ? (
        <DialogForm submitLabel="Save access" error={error} busy={busy} onSubmit={save}>
          <PeopleChecklist people={people} selected={selected} onChange={setSelected} />
        </DialogForm>
      ) : (
        <p className="text-[14px]">Only the hiring manager and the interviewers&apos; managers can be given access. None are set.</p>
      )}
    </Dialog>
  );
}
