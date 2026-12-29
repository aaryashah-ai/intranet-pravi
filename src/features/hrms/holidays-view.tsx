"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { Panel } from "@/shared/ui/panel";
import { MUTED } from "@/shared/ui/styles";
import { can } from "@/shared/lib/access";
import { deleteHoliday, loadHolidays, saveHoliday, type Holiday } from "@/shared/api/leave";
import { cn } from "@/shared/lib/cn";
import { formatDay, today } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";

const weekday = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

/** Company holidays this year and next. They do not count as leave. */
export function HolidaysView() {
  const { me, openDialog, run } = useApp();
  const manage = can(me, "leave.manage");
  const year = Number(today().slice(0, 4));
  const { value, error, reload } = useLoaded("holidays", () => loadHolidays(`${year}-01-01`, `${year + 1}-12-31`));
  if (!value) return <LoadState error={error} onRetry={reload} />;
  const edit = (holiday?: Holiday) => openDialog(<HolidayDialog holiday={holiday} onSaved={reload} />);

  return (
    <div className="flex max-w-[640px] flex-col gap-8">
      {[year, year + 1].map((y) => {
        const days = value.filter((h) => h.day.startsWith(String(y))).sort((a, b) => a.day.localeCompare(b.day));
        return (
          <Panel
            key={y}
            title={`Holidays ${y}`}
            action={
              manage && y === year ? (
                <Button onClick={() => edit()}>
                  <Plus className="size-4" />
                  Add a holiday
                </Button>
              ) : null
            }
          >
            {days.length ? (
              days.map((h) => (
                <div key={h.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3 text-[14px]", h.day < today() && "opacity-55")}>
                  <span className="w-16 font-medium tabular-nums">{formatDay(h.day)}</span>
                  <span className="min-w-0 flex-1">
                    {h.name}
                    <span className={cn("block text-[12.5px]", MUTED)}>{weekday(h.day)}</span>
                  </span>
                  {manage ? (
                    <>
                      <Button onClick={() => edit(h)}>Edit</Button>
                      <Button
                        variant="danger"
                        onClick={() =>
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
                          )
                        }
                      >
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
        );
      })}
    </div>
  );
}

function HolidayDialog({ holiday, onSaved }: { holiday?: Holiday; onSaved: () => Promise<void> }) {
  const { busy, error, setError, submit } = useSubmit();
  const [day, setDay] = useState(holiday?.day ?? "");
  const [name, setName] = useState(holiday?.name ?? "");
  const save = () => {
    if (!day || !name.trim()) return setError("Add a date and a name.");
    void submit(async () => {
      await saveHoliday(holiday?.id ?? null, { day, name: name.trim() });
      await onSaved();
    }, "Holiday saved");
  };
  return (
    <Dialog title={holiday ? "Edit holiday" : "Add a holiday"} note="Leave that was already asked for keeps its number of days.">
      <DialogForm submitLabel="Save holiday" error={error} busy={busy} onSubmit={save}>
        <TextField label="Date" type="date" value={day} onChange={setDay} />
        <TextField label="Name" value={name} onChange={setName} />
      </DialogForm>
    </Dialog>
  );
}
