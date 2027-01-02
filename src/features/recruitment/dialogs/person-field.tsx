import { SelectField, type SelectOption } from "@/shared/ui/select";
import { orNobody, personOptions } from "./shared";
import type { PersonId } from "@/shared/lib/types";

interface PersonFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  people: PersonId[] | SelectOption[];
  /** First choice, for nobody in particular. */
  nobody?: string;
  required?: boolean;
  hint?: string;
}

/** Choose one person. Every list of people in the ATS can be searched by name. */
export function PersonField({ people, nobody, ...props }: PersonFieldProps) {
  const options = people.map((person) => (typeof person === "string" ? personOptions([person])[0] : person));
  return <SelectField {...props} search="Search by name" options={nobody ? [orNobody(nobody), ...options] : options} />;
}
