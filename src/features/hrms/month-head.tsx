import { ChevronLeft, ChevronRight } from "lucide-react";
import { today } from "@/shared/lib/format";
import { monthName, monthOf, shiftMonth, WEEKDAYS } from "@/shared/lib/month";

interface MonthHeadProps {
  month: string;
  onMonth: (month: string) => void;
  /** The names of the days, for a calendar below. */
  weekdays?: boolean;
}

/** Name of the month with buttons to move, above the names of the days. */
export function MonthHead({ month, onMonth, weekdays = true }: MonthHeadProps) {
  const now = monthOf(today());
  return (
    <>
      <div className="lc-head">
        <h2 aria-live="polite">{monthName(month)}</h2>
        {month === now ? null : (
          <button type="button" className="now" onClick={() => onMonth(now)}>
            Today
          </button>
        )}
        <button type="button" aria-label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))}>
          <ChevronLeft className="size-4" />
        </button>
        <button type="button" aria-label="Next month" onClick={() => onMonth(shiftMonth(month, 1))}>
          <ChevronRight className="size-4" />
        </button>
      </div>
      {weekdays ? (
        <div className="lc-names" aria-hidden="true">
          {WEEKDAYS.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
      ) : null}
    </>
  );
}
