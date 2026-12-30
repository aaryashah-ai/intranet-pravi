"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { DateField } from "@/shared/ui/date-field";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { Panel } from "@/shared/ui/panel";
import { PillGroup } from "@/shared/ui/pill-group";
import { MUTED } from "@/shared/ui/styles";
import { can } from "@/shared/lib/access";
import { deleteHoliday, loadHolidays, saveHoliday, type Holiday } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { isDay } from "@/shared/lib/days";
import { formatDay, today } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

const weekday = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
const yearOf = (day: string) => day.slice(0, 4);

/** Company holidays this year or next. They do not count as leave. */
export function HolidaysView() {
  const { me, openDialog, run } = useApp();
  const manage = can(me, "holidays.manage");
  const thisYear = yearOf(today());
  const years = [thisYear, String(Number(thisYear) + 1)];
  const [year, setYear] = useState(thisYear);
  const { value, error, reload } = useLoaded("holidays", () => loadHolidays(`${years[0]}-01-01`, `${years[1]}-12-31`));
  if (!value) return <LoadState error={error} onRetry={reload} />;

  const of = (y: string) => value.filter((h) => yearOf(h.day) === y).sort((a, b) => a.day.localeCompare(b.day));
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
        confirmLabel="Remove holiday"
        onConfirm={() =>
          void run(async () => {
            await deleteHoliday(h.id);
            await reload();
          }, "Holiday removed")
        }
      />,
    );

  return (
    <div className="max-w-[640px]">
      <div className="mb-6">
        <PillGroup
          as="tabs"
          label="Year"
          value={year}
          options={years.map((y) => ({ value: y, label: y, count: of(y).length }))}
          onChange={setYear}
        />
      </div>
      <Panel
        title={`Holidays ${year}`}
        action={
          manage ? (
            <Button onClick={() => edit()}>
              <Plus className="size-4" />
              Add a holiday
            </Button>
          ) : null
        }
      >
        {of(year).length ? (
          of(year).map((h) => (
            <div key={h.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3 text-[14px]", h.day < today() && "opacity-55")}>
              <span className="w-16 font-medium tabular-nums">{formatDay(h.day)}</span>
              <span className="min-w-0 flex-1">
                {h.name}
                <span className={cn("block text-[12.5px]", MUTED)}>{weekday(h.day)}</span>
              </span>
              {manage ? (
                <>
                  <Button aria-label={`Edit ${h.name}`} onClick={() => edit(h)}>
                    Edit
                  </Button>
                  <Button variant="danger" aria-label={`Remove ${h.name}`} onClick={() => remove(h)}>
                    Remove
                  </Button>
                </>
              ) : null}
            </div>
          ))
        ) : (
          <p className={cn("px-4 py-3.5 text-[13.5px]", MUTED)}>No holidays added yet.</p>
        )}
      </Panel>
    </div>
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
    <Dialog title={holiday ? "Edit holiday" : "Add a holiday"} note="Leave that was already asked for keeps its number of days.">
      <DialogForm submitLabel="Save holiday" error={error} busy={busy} onSubmit={save}>
        <DateField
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
        <TextField label="Name" value={name} onChange={setName} />
      </DialogForm>
    </Dialog>
  );
}
