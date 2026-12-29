"use client";

import { useState } from "react";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { Field } from "@/shared/ui/field";
import { importCandidates, type ImportResult } from "@/shared/api/recruitment";
import { plural } from "@/shared/lib/format";
import type { Job } from "@/shared/lib/types";
import { useSubmit } from "@/shared/lib/use-submit";
import { errorText, useApp } from "@/shared/store/app-store";

const COLUMNS = "full_name, email, phone, city, experience_years, notice_period_days, class_10, class_12, degree, masters";
const STATUS = { ready: "Ready", imported: "Imported", duplicate: "Already applied", invalid: "Has a problem" };

/** Adds candidates from a spreadsheet. The file is checked first, and nothing is saved until it is confirmed. */
export function ImportDialog({ job }: { job: Job }) {
  const { reload } = useApp();
  const { busy, error, setError, submit, requestId } = useSubmit();
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<ImportResult | null>(null);
  const [checking, setChecking] = useState(false);
  const ready = check?.rows.filter((r) => r.status === "ready").length ?? 0;
  const problems = check?.rows.filter((r) => r.status !== "ready") ?? [];

  const choose = async (next: File | null) => {
    setFile(next);
    setCheck(null);
    setError("");
    if (!next) return;
    setChecking(true);
    try {
      setCheck(await importCandidates(requestId([next.name, next.size, next.lastModified, "check"]), job.id, next, true));
    } catch (problem) {
      setError(errorText(problem));
    }
    setChecking(false);
  };
  const save = () =>
    void submit(async () => {
      await importCandidates(requestId([file!.name, file!.size, file!.lastModified, "save"]), job.id, file!, false);
      await reload();
    }, `${plural(ready, "candidate")} imported. They are under On hold.`);

  return (
    <Dialog title="Import candidates" note={`${job.title}. Imported people start On hold.`}>
      <DialogForm submitLabel={ready ? `Import ${ready}` : "Import"} error={error} busy={busy || checking} disabled={!ready} onSubmit={save}>
        <Field label="Spreadsheet (CSV or Excel, up to 500 rows)" hint={`Columns: ${COLUMNS}. Only the name and email are needed.`}>
          {(id) => (
            <input
              id={id}
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => void choose(e.target.files?.[0] ?? null)}
              className="text-[13px] file:mr-3 file:h-9 file:cursor-pointer file:rounded-[10px] file:border file:bg-background file:px-3 file:text-foreground"
            />
          )}
        </Field>
        {check ? (
          <div role="status" className="text-[13.5px]">
            <p>
              {plural(ready, "candidate")} ready.{problems.length ? ` ${plural(problems.length, "row")} will be left out:` : ""}
            </p>
            {problems.length ? (
              <ul className="mt-2 max-h-[180px] divide-y divide-foreground/[0.07] overflow-y-auto rounded-[12px] border">
                {problems.map((r) => (
                  <li key={r.row} className="px-3.5 py-2 text-[13px]">
                    Row {r.row}
                    {r.email ? `, ${r.email}` : ""}: {r.error ?? STATUS[r.status]}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </DialogForm>
    </Dialog>
  );
}
