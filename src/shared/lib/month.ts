import { addDays } from "./format";

const atMidnight = (day: string) => new Date(`${day}T00:00:00Z`);
const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  atMidnight(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "2027-01-14" -> "2027-01" */
export const monthOf = (day: string) => day.slice(0, 7);
/** "2027-01" -> "January 2027" */
export const monthName = (month: string) => label(`${month}-01`, { month: "long", year: "numeric" });
/** "2027-01-14" -> "Thu 14 Jan" */
export const shortDay = (day: string) => label(day, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
/** "2027-01-14" -> "Thursday 14 January 2027" */
export const longDay = (day: string) => label(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** Sunday, or a Saturday the leave policy makes a weekly off: saturdaysOff are the first to the fifth of a month. */
export const isWeekend = (day: string, saturdaysOff: number[]) => {
  const date = atMidnight(day);
  return date.getUTCDay() === 0 || (date.getUTCDay() === 6 && saturdaysOff.includes(Math.ceil(date.getUTCDate() / 7)));
};

/** shiftMonth("2027-01", -1) -> "2026-12" */
export function shiftMonth(month: string, by: number) {
  const d = atMidnight(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}

/** The weeks a month touches, Monday first, with the days of the months around it. */
export function weeksOf(month: string): string[][] {
  const first = `${month}-01`;
  let start = addDays(first, -((atMidnight(first).getUTCDay() + 6) % 7));
  const weeks: string[][] = [];
  while (!weeks.length || monthOf(start) === month) {
    const monday = start;
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
    start = addDays(start, 7);
  }
  return weeks;
}
