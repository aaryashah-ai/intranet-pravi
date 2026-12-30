import { toneOf } from "./people";

export { toneOf };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-01-14" -> "14 Jan" */
export function formatDay(date: string) {
  const [, month, day] = date.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

/** "2027-01-14" -> "14 Jan 2027" */
export const formatDate = (date: string) => `${formatDay(date)} ${date.slice(0, 4)}`;

/** Digits, spaces and dashes, with an optional country code. */
export const isPhone = (text: string) => /^\+?[\d\s-]{7,16}$/.test(text);

/** plural(1, "day") -> "1 day"; plural(3, "day") -> "3 days" */
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** addDays("2027-01-30", 3) -> "2027-02-02" */
export function addDays(date: string, count: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}

/** The first Monday to Friday after a date. */
export function nextWorkingDay(date: string) {
  let day = addDays(date, 1);
  while (!workingDays(day, day)) day = addDays(day, 1);
  return day;
}

/** Monday to Friday days between two dates, both included. */
export function workingDays(from: string, to: string) {
  let days = 0;
  const end = new Date(`${to}T00:00:00Z`);
  for (const d = new Date(`${from}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() % 6) days++;
  }
  return days;
}

export const initials = (name: string) =>
  name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** Spread on an element that holds only a person's name to put their initials in front of it. */
export const withInitials = (name: string) => ({ "data-av": initials(name), "data-tone": toneOf(name) });

export const slug = (text: string) => text.toLowerCase().replace(/ /g, "-");

/* ---------- India time ---------- */
const INDIA = "Asia/Kolkata";
const dateParts = new Intl.DateTimeFormat("en-CA", { timeZone: INDIA, year: "numeric", month: "2-digit", day: "2-digit" });
const timeParts = new Intl.DateTimeFormat("en-GB", { timeZone: INDIA, hour: "2-digit", minute: "2-digit" });

/** Day in India, e.g. "2027-01-14". Without a time it is today. */
export const dayOf = (at: string | Date = new Date()) => dateParts.format(new Date(at));
export const today = () => dayOf();
/** "14:30" in India. */
export const timeOf = (at: string) => timeParts.format(new Date(at));
/** A day and time in India, in the form the backend takes. */
export const indiaTime = (day: string, time: string) => `${day}T${time}:00+05:30`;
/** "14 Jan at 14:30" */
export const formatMoment = (at: string) => `${formatDay(dayOf(at))} at ${timeOf(at)}`;

/** "now", "12m", "3h", "2d", then the date. */
export function ago(at: string) {
  const minutes = Math.floor((Date.now() - new Date(at).getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 1440)}d`;
  return formatDay(dayOf(at));
}

/** 1200000 -> "12,00,000" */
export const formatRupees = (amount: number) => amount.toLocaleString("en-IN");

/** "7.00" -> "7", "2.50" -> "2.5" */
export const formatNumber = (value: string | number) => String(Number(value));
