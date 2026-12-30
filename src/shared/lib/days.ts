/** Dates typed by hand, and the limits they are checked against. */
export interface DayRange {
  min?: string;
  max?: string;
}
export const DATE_LIMITS = { min: "1930-01-01", max: "2100-12-31" };

/** Whether this is a real day written as "2027-01-14". */
export function isDay(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

/** "2027-01-14" -> "14/01/2027" */
export const showDay = (day: string) => day.split("-").reverse().join("/");

/** Reads what is being typed. Gives "2027-01-14" once it is a real day, and the text until then. */
export function readDay(typed: string, before: string) {
  let text = typed.trim();
  if (isDay(text)) return text;
  if (/^\d{8}$/.test(text)) text = `${text.slice(0, 2)}/${text.slice(2, 4)}/${text.slice(4)}`;
  text = text.replace(/[^\d/.\- ]/g, "").replace(/[.\- /]+/g, "/").slice(0, 10);
  // the slashes come by themselves, but not while deleting
  if (typed.length > before.length) {
    text = text.replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2");
    if (/^(\d{2}|\d{2}\/\d{2})$/.test(text)) text += "/";
  }
  const [day, month, year] = text.split("/");
  if (!year || year.length !== 4) return text;
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isDay(iso) ? iso : text;
}

/** The same day some years later, or earlier with a minus. */
export function addYears(day: string, count: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + count);
  return d.toISOString().slice(0, 10);
}

/** Full years between two days. */
export const yearsBetween = (from: string, to: string) =>
  Number(to.slice(0, 4)) - Number(from.slice(0, 4)) - (to.slice(5) < from.slice(5) ? 1 : 0);
