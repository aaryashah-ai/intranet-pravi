"use client";

import { useState, type ReactNode } from "react";
import { Checkbox } from "@/shared/ui/controls";
import { SearchField } from "@/shared/ui/search-field";
import { cn } from "@/shared/lib/cn";
import { nameOf } from "@/shared/lib/people";
import type { PersonId } from "@/shared/lib/types";

interface PeopleChecklistProps {
  people: PersonId[];
  selected: PersonId[];
  onChange: (selected: PersonId[]) => void;
  /** Most people that can be ticked, and why. */
  max?: number;
  maxNote?: string;
  /** Shown at the end of a person's row. */
  detail?: (id: PersonId) => ReactNode;
}

export function PeopleChecklist({ people, selected, onChange, max = Infinity, maxNote, detail }: PeopleChecklistProps) {
  const [query, setQuery] = useState("");
  const shown = people.filter((id) => nameOf(id).toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="flex flex-col gap-2">
      <SearchField label="Search people" placeholder="Search by name" value={query} onChange={setQuery} />
      <ul className="max-h-[340px] divide-y divide-foreground/[0.07] overflow-y-auto rounded-[12px] border">
        {shown.length ? null : <li className="px-3.5 py-3 text-[14px] text-foreground/55">Nobody found.</li>}
        {shown.map((id) => {
          const on = selected.includes(id);
          const locked = !on && selected.length >= max ? maxNote : undefined;
          const toggle = () => onChange(on ? selected.filter((p) => p !== id) : [...selected, id]);
          return (
            <li
              key={id}
              title={locked}
              // the whole row ticks, apart from what else is in it
              onClick={(event) => {
                if (!locked && !(event.target as Element).closest("button, input")) toggle();
              }}
              className={cn(
                locked ? "cursor-not-allowed text-foreground/45" : "cursor-pointer hover:bg-foreground/[0.025]",
                "flex min-h-[52px] items-center gap-3 px-3.5 py-1.5 text-[14px]",
              )}
            >
              <Checkbox label={nameOf(id)} checked={on} locked={locked} onChange={toggle} />
              {nameOf(id)}
              {detail?.(id)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
