import { TextField } from "@/shared/ui/field";
import { askedIn, labelOf, type Values } from "@/shared/lib/variables";

interface AskedValuesProps {
  subject: string;
  body: string;
  values: Values;
  onChange: (values: Values) => void;
}

/** A box for each variable of an email that is not filled in automatically. */
export function AskedValues({ subject, body, values, onChange }: AskedValuesProps) {
  const asked = askedIn(subject, body);
  if (!asked.length) return null;
  return (
    <fieldset className="grid gap-3 rounded-[12px] border bg-(--paper) p-3.5 sm:grid-cols-2">
      <legend className="sr-only">Fill in for This Email</legend>
      {asked.map((key) => (
        <TextField key={key} label={labelOf(key)} value={values[key] ?? ""} maxLength={300} onChange={(value) => onChange({ ...values, [key]: value })} />
      ))}
    </fieldset>
  );
}

/** What to send, or what is still missing. */
export function askedValues(subject: string, body: string, values: Values) {
  const asked = askedIn(subject, body);
  const missing = asked.filter((key) => !values[key]?.trim());
  return {
    problem: missing.length ? `Fill in: ${missing.map(labelOf).join(", ")}.` : "",
    values: Object.fromEntries(asked.map((key) => [key, values[key]?.trim() ?? ""])),
  };
}
