"use client";

import { Check } from "lucide-react";
import { Fragment } from "react";
import type { PermissionInfo } from "@/shared/api/people";
import type { Permission } from "@/shared/lib/access";

const ACTIONS = [
  { id: "read", label: "See" },
  { id: "create", label: "Add" },
  { id: "update", label: "Change" },
  { id: "delete", label: "Remove" },
] as const;

/** Adds the ticks and everything they need, also in other rows. */
export function ticked(chosen: Permission[], add: Permission[], catalog: PermissionInfo[], included: Permission[] = []): Permission[] {
  const needs = new Map(catalog.map((p) => [p.key, p.needs]));
  const all = new Set([...chosen, ...add]);
  // a set grows while it is walked, so what a needed tick needs follows too
  for (const key of all) for (const need of needs.get(key) ?? []) if (!included.includes(need)) all.add(need);
  return [...all];
}

/** Takes the ticks out, and whatever cannot stay without them. */
export function unticked(chosen: Permission[], take: Permission[], catalog: PermissionInfo[], included: Permission[] = []): Permission[] {
  const gone = new Set(take.filter((p) => !included.includes(p)));
  const needs = new Map(catalog.map((p) => [p.key, p.needs]));
  let left = chosen.filter((p) => !gone.has(p));
  let before = -1;
  while (left.length !== before) {
    before = left.length;
    left = left.filter((p) => (needs.get(p) ?? []).every((need) => left.includes(need) || included.includes(need)));
  }
  return left;
}

interface AccessGridProps {
  catalog: PermissionInfo[];
  chosen: Permission[];
  /** Ticked, greyed out and locked: what the role comes with. */
  included?: Permission[];
  /** Ticks that cannot be given here, such as logging calls to anyone but HR. */
  hidden?: Permission[];
  /** Nothing can be changed without it. */
  onChange?: (chosen: Permission[]) => void;
}

/** One row for each area, with See, Add, Change and Remove. A dash where that does not exist. */
export function AccessGrid({ catalog, chosen, included = [], hidden = [], onChange }: AccessGridProps) {
  const shown = catalog.filter((p) => !hidden.includes(p.key));
  const sections = [...new Set(shown.map((p) => p.section))];
  const has = (key: Permission) => included.includes(key) || chosen.includes(key);
  /** Ticks all of them, or clears them when they are all ticked already. */
  const toggle = (rows: PermissionInfo[]) => {
    const keys = rows.map((p) => p.key).filter((p) => !included.includes(p));
    if (!onChange || !keys.length) return;
    onChange(keys.every(has) ? unticked(chosen, keys, catalog, included) : ticked(chosen, keys, catalog, included));
  };

  return (
    <div className="pp-grid">
      {sections.map((section) => {
        const rows = shown.filter((p) => p.section === section);
        const areas = [...new Set(rows.map((p) => p.area))];
        return (
          <table key={section} aria-label={section}>
            <thead>
              <tr>
                <th scope="col">{section}</th>
                {ACTIONS.map((action) => (
                  <th key={action.id} scope="col">
                    {onChange ? (
                      <button type="button" aria-label={`${action.label}: all of ${section}`} onClick={() => toggle(rows.filter((p) => p.action === action.id))}>
                        {action.label}
                      </button>
                    ) : (
                      action.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {areas.map((area) => {
                const own = rows.filter((p) => p.area === area);
                const name = own[0].area_name;
                return (
                  <tr key={area}>
                    <th scope="row">
                      {onChange ? (
                        <button type="button" onClick={() => toggle(own)}>
                          {name}
                        </button>
                      ) : (
                        name
                      )}
                    </th>
                    {ACTIONS.map((action) => {
                      const power = own.find((p) => p.action === action.id);
                      if (!power) {
                        return (
                          <td key={action.id}>
                            <span aria-hidden>–</span>
                          </td>
                        );
                      }
                      const locked = !onChange || included.includes(power.key);
                      return (
                        <Fragment key={action.id}>
                          <td>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={has(power.key)}
                              aria-disabled={locked || undefined}
                              aria-label={`${action.label}: ${name}`}
                              data-included={included.includes(power.key) || undefined}
                              onClick={() => {
                                if (!locked) onChange?.(has(power.key) ? unticked(chosen, [power.key], catalog, included) : ticked(chosen, [power.key], catalog, included));
                              }}
                            >
                              <Check aria-hidden strokeWidth={3} />
                            </button>
                          </td>
                        </Fragment>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}

/** What somebody has, one line for each area: "Jobs: see, add, change". */
export function AccessSummary({ label, catalog, powers, included = false }: { label: string; catalog: PermissionInfo[]; powers: Permission[]; included?: boolean }) {
  const lines = [...new Set(catalog.filter((p) => powers.includes(p.key)).map((p) => p.area))].map((area) => {
    const own = catalog.filter((p) => p.area === area);
    const got = own.filter((p) => powers.includes(p.key));
    const words = own.length > 1 && got.length === own.length ? "full" : got.map((p) => ACTIONS.find((a) => a.id === p.action)!.label.toLowerCase()).join(", ");
    return `${own[0].area_name}: ${words}`;
  });
  return (
    <div className="pp-access" data-included={included || undefined}>
      <h4>{label}</h4>
      <ul aria-label={label}>
        {lines.map((line) => (
          <li key={line}>
            <Check aria-hidden className="size-3.5" />
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}
