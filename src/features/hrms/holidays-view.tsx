"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { DateField } from "@/shared/ui/date-field";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { PillGroup } from "@/shared/ui/pill-group";
import { FOCUS_RING, MUTED } from "@/shared/ui/styles";
import { can } from "@/shared/lib/access";
import { deleteHoliday, loadHolidays, saveHoliday, type Holiday } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { isDay } from "@/shared/lib/days";
import { today } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { DateTile } from "./leave-row";

const weekday = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
const yearOf = (day: string) => day.slice(0, 4);
/** "Tuesday, in 27 days" */
const whenIs = (day: string) => {
  const left = Math.round((Date.parse(day) - Date.parse(today())) / 86_400_000);
  return `${weekday(day)}${left < 0 ? "" : left === 0 ? ", today" : left === 1 ? ", tomorrow" : `, in ${left} days`}`;
};

/** Company holidays this year or next. They do not count as leave. */
export function HolidaysView() {
  const { me, openDialog, run } = useApp();
  const [mayAdd, mayChange, mayRemove] = [can(me, "holidays.create"), can(me, "holidays.update"), can(me, "holidays.delete")];
  const thisYear = yearOf(today());
  const years = [thisYear, String(Number(thisYear) + 1)];
  const [picked, setYear] = useState<string>();
  const { value, error, reload } = useLoaded("holidays", () => loadHolidays(`${years[0]}-01-01`, `${years[1]}-12-31`));
  if (!value) return <LoadState error={error} onRetry={reload} />;

  const of = (y: string) => value.filter((h) => yearOf(h.day) === y).sort((a, b) => a.day.localeCompare(b.day));
  const next = value.filter((h) => h.day >= today()).sort((a, b) => a.day.localeCompare(b.day))[0];
  // late in December this year has nothing left to show
  const year = picked ?? (next ? yearOf(next.day) : thisYear);
  const edit = (holiday?: Holiday) =>
    openDialog(
      <HolidayDialog
        holiday={holiday}
        year={year}
        years={years}
        onSaved={async (day) => {
          await reload();
          setYear(yearOf(day));
        }}
      />,
    );
  const remove = (h: Holiday) =>
    openDialog(
      <ConfirmDialog
        title={`Remove ${h.name}?`}
        note="Leave that was already asked for keeps its number of days."
        confirmLabel="Remove Holiday"
        onConfirm={() =>
          run(async () => {
            await deleteHoliday(h.id);
            await reload();
          }, "Holiday removed", "Removing the holiday…")
        }
      />,
    );

  return (
    <section aria-label={`Holidays ${year}`}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <PillGroup
          as="tabs"
          label="Year"
          value={year}
          options={years.map((y) => ({ value: y, label: y, count: of(y).length }))}
          onChange={setYear}
        />
        {mayAdd ? (
          <Button variant="primary" onClick={() => edit()}>
            <Plus className="size-4" />
            Add a Holiday
          </Button>
        ) : null}
      </div>
      {of(year).length ? (
        <ul className="hl">
          {of(year).map((h) => (
            <li key={h.id} data-tone={h.day < today() ? "off" : undefined} data-next={h === next || undefined}>
              <DateTile from_day={h.day} to_day={h.day} />
              <p>
                {h.name}
                <small>{whenIs(h.day)}</small>
              </p>
              {mayChange || mayRemove ? (
                <span className="flex">
                  {mayChange ? (
                    <button type="button" title="Edit" aria-label={`Edit ${h.name}`} className={FOCUS_RING} onClick={() => edit(h)}>
                      <Pencil aria-hidden="true" />
                    </button>
                  ) : null}
                  {mayRemove ? (
                    <button type="button" title="Remove" aria-label={`Remove ${h.name}`} className={cn("gone", FOCUS_RING)} onClick={() => remove(h)}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  ) : null}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn("text-[14px]", MUTED)}>No holidays added for {year} yet.</p>
      )}
    </section>
  );
}

interface HolidayDialogProps {
  holiday?: Holiday;
  /** The year on the screen, where the calendar opens. */
  year: string;
  /** First and last year a holiday can be in. */
  years: string[];
  onSaved: (day: string) => Promise<void>;
}

function HolidayDialog({ holiday, year, years, onSaved }: HolidayDialogProps) {
  const { busy, error, setError, submit } = useSubmit();
  const [day, setDay] = useState(holiday?.day ?? "");
  const [name, setName] = useState(holiday?.name ?? "");
  const range = { min: `${years[0]}-01-01`, max: `${years[1]}-12-31` };
  const problem =
    day && !isDay(day)
      ? "Write the date as dd/mm/yyyy."
      : day && (day < range.min || day > range.max)
        ? `Choose a date in ${years.join(" or ")}.`
        : undefined;
  const save = () => {
    if (!day || !name.trim()) return setError("Add a date and a name.");
    if (problem) return setError(problem);
    void submit(async () => {
      await saveHoliday(holiday?.id ?? null, { day, name: name.trim() });
      await onSaved(day);
    }, "Holiday saved");
  };
  return (
    <Dialog title={holiday ? "Edit Holiday" : "Add a Holiday"} note="Leave that was already asked for keeps its number of days.">
      <DialogForm submitLabel="Save Holiday" error={error} busy={busy} onSubmit={save}>
        <DateField
          required
          label="Date"
          value={day}
          onChange={(value) => {
            setDay(value);
            setError("");
          }}
          error={problem}
          opensOn={year === yearOf(today()) ? today() : `${year}-01-01`}
          {...range}
        />
        <TextField label="Name" required value={name} onChange={setName} />
      </DialogForm>
    </Dialog>
  );
}
