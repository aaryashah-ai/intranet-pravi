import type { SelectOption } from "@/shared/ui/select";
import { nameOf } from "@/shared/lib/people";
import type { PersonId } from "@/shared/lib/types";

/** Two fields side by side. */
export const TWO_COLUMNS = "grid gap-4 sm:grid-cols-2";

export const personOptions = (ids: PersonId[]): SelectOption[] =>
  ids.map((id) => ({ value: id, label: nameOf(id), isPerson: true }));

/** Stands for "nobody chosen" in a list, because an option needs a value. */
export const NOBODY = "none";
export const orNobody = (label: string): SelectOption => ({ value: NOBODY, label });
export const chosen = (value: string) => (value === NOBODY ? null : value);
