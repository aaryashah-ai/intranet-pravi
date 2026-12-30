import type { ChangeEvent, ComponentProps } from "react";
import { TextField } from "@/shared/ui/field";
import { formatRupees as withCommas } from "@/shared/lib/format";

/** What HR typed for one pay figure: either one total, or a fixed and a variable part. */
export interface Pay {
  split: boolean;
  /** The whole pay, or only the fixed part once split. */
  main: string;
  variable: string;
}
export const NO_PAY: Pay = { split: false, main: "", variable: "" };

const amount = (text: string) => (text ? Number(text.replace(/\D/g, "")) : null);

/** The yearly total and its variable part. variable is null when there is no split. */
export function payOf({ split, main, variable }: Pay) {
  const extra = split ? amount(variable) : null;
  const base = amount(main);
  return { total: base === null ? null : base + (extra ?? 0), variable: extra };
}

/** True when only the variable part is filled in. */
export const missesFixed = (pay: Pay) => pay.split && !pay.main && !!pay.variable;

/** Groups digits the Indian way while typing (1200000 -> 12,00,000) and keeps the cursor in place. */
function formatRupees({ target }: ChangeEvent<HTMLInputElement>) {
  let digitsBefore = target.value.slice(0, target.selectionStart ?? 0).replace(/\D/g, "").length;
  const text = target.value
    .replace(/\..*/, "")
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 9)
    .replace(/\B(?=(\d\d)*\d{3}$)/g, ",");
  let cursor = 0;
  for (; cursor < text.length && digitsBefore > 0; cursor++) {
    if (/\d/.test(text[cursor])) digitsBefore--;
  }
  target.value = text;
  target.setSelectionRange(cursor, cursor);
  return text;
}

interface PayFieldProps {
  /** "Current" or "Expected" */
  name: string;
  placeholder: string;
  value: Pay;
  onChange: (value: Pay) => void;
}

/** A yearly pay figure that HR may split into fixed + variable. */
export function PayField({ name, placeholder, value, onChange }: PayFieldProps) {
  const { total } = payOf(value);
  const box = (key: "main" | "variable", label: string, props: Pick<ComponentProps<"input">, "placeholder" | "aria-label">) => (
    <TextField
      label={label}
      inputMode="numeric"
      value={value[key]}
      onChange={(text) => onChange({ ...value, [key]: text })}
      format={formatRupees}
      {...props}
    />
  );
  // what is typed so far carries over: the total becomes the fixed part, and the parts add up again
  const toggle = () =>
    onChange(
      value.split
        ? { split: false, main: total === null ? value.variable : withCommas(total), variable: "" }
        : { ...value, split: true },
    );
  return (
    <div className="min-w-0">
      {value.split ? (
        <div className="grid grid-cols-2 gap-2">
          {box("main", `${name} fixed`, { "aria-label": `${name} fixed pay, ₹ a year` })}
          {box("variable", "Variable", { "aria-label": `${name} variable pay, ₹ a year` })}
        </div>
      ) : (
        box("main", `${name} pay (₹ a year)`, { placeholder })
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-[12.5px] text-foreground/50">
        <button
          type="button"
          className="cursor-pointer underline underline-offset-2 hover:text-foreground"
          aria-label={value.split ? `Enter ${name.toLowerCase()} pay as one amount` : `Split ${name.toLowerCase()} pay into fixed and variable`}
          onClick={toggle}
        >
          {value.split ? "Use one amount" : "Split into fixed + variable"}
        </button>
        {value.split && total !== null ? <span>Total ₹{withCommas(total)}</span> : null}
      </div>
    </div>
  );
}
