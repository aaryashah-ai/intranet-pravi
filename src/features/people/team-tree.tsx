"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { TreePerson } from "@/shared/api/people";
import { can } from "@/shared/lib/access";
import { cn } from "@/shared/lib/cn";
import { withInitials } from "@/shared/lib/format";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";

/** More people than this under one person are listed below each other, or the page would get very wide. */
const SIDE_BY_SIDE = 4;

interface TeamTreeProps {
  people: TreePerson[];
  hasManager: boolean;
  onChooseManager: () => void;
}

/** A super admin, the team's manager under them, and then everyone else. The backend decides who stands under whom. */
export function TeamTree({ people, hasManager, onChooseManager }: TeamTreeProps) {
  const below = (id: string | null) => people.filter((p) => p.under_id === id);
  return (
    <div className="tt" role="region" aria-label="People in this team" tabIndex={0}>
      <ul>
        {below(null).map((top) => {
          if (hasManager) return <Node key={top.id} person={top} below={below} />;
          const others = below(top.id);
          return (
            <li key={top.id}>
              <Card person={top} />
              <ul>
                <li>
                  <div className="card none">
                    <span>
                      <b>No manager yet</b>
                      <Button className="mt-1.5" onClick={onChooseManager}>
                        Choose a manager
                      </Button>
                    </span>
                  </div>
                  <Below people={others} below={below} />
                </li>
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type FindBelow = (id: string) => TreePerson[];

function Card({ person }: { person: TreePerson }) {
  const { me } = useApp();
  const level =
    person.level === "super_admin" ? "Super admin" : person.level === "manager" ? (person.in_team ? "Manager" : "Manager, from another team") : "";
  return (
    <div className="card" {...withInitials(person.name)}>
      <span>
        {can(me, "people.manage") ? <Link href={`/people/${person.user_id}`}>{person.name}</Link> : <b>{person.name}</b>}
        {person.job_title === level ? null : <small>{person.job_title}</small>}
        {level ? <em>{level}</em> : null}
        {person.reports_to ? <small>Reports to {person.reports_to}</small> : null}
      </span>
    </div>
  );
}

function Below({ people, below }: { people: TreePerson[]; below: FindBelow }) {
  if (!people.length) return null;
  const stacked = people.length > SIDE_BY_SIDE && people.every((p) => !below(p.id).length);
  return (
    <ul className={cn(stacked && "stack")}>
      {people.map((p) => (
        <Node key={p.id} person={p} below={below} />
      ))}
    </ul>
  );
}

function Node({ person, below }: { person: TreePerson; below: FindBelow }) {
  const [open, setOpen] = useState(true);
  const under = below(person.id);
  const countOf = (people: TreePerson[]): number => people.reduce((sum, p) => sum + 1 + countOf(below(p.id)), 0);
  const count = countOf(under);
  return (
    <li>
      <Card person={person} />
      {under.length ? (
        <>
          <button type="button" aria-expanded={open} aria-label={`${count} under ${person.name}`} onClick={() => setOpen(!open)}>
            {count}
            <ChevronDown aria-hidden="true" />
          </button>
          {open ? <Below people={under} below={below} /> : null}
        </>
      ) : null}
    </li>
  );
}
