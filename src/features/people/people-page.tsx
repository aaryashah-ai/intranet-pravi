"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { Button } from "@/shared/ui/button";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { SearchField } from "@/shared/ui/search-field";
import { Tag } from "@/shared/ui/tag";
import { mayManageRole } from "@/shared/lib/access";
import { loadAccounts, loadEmployees, type Account, type Employee } from "@/shared/api/people";
import { withInitials } from "@/shared/lib/format";
import type { AccountRole } from "@/shared/lib/types";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";

/** Managers are not a role: they are employees who lead a team or have people reporting to them. */
type Level = AccountRole | "manager";

/** Highest first. */
const LEVELS: { id: Level; name: string; note: string }[] = [
  { id: "super_admin", name: "Super admins", note: "Full access, and decide what others can do" },
  { id: "admin", name: "Admins", note: "Run accounts, teams and hiring" },
  { id: "hr", name: "HR", note: "Run hiring, leave and people's records" },
  { id: "manager", name: "Managers", note: "Employees who lead a team or approve leave" },
  { id: "employee", name: "Employees", note: "Their own profile, leave and work" },
];

/** An account, with the employee record that belongs to it. */
interface Person {
  account: Account;
  employee: Employee | null;
}

/** Everyone with an account. The only way into the intranet is to be added here. */
export function PeoplePage() {
  const router = useRouter();
  const { value, error, reload } = useLoaded("people", async () => {
    const [accounts, employees] = await Promise.all([loadAccounts(), loadEmployees()]);
    const byUser = new Map(employees.map((e) => [e.user_id, e]));
    return accounts
      .map((account): Person => ({ account, employee: byUser.get(account.id) ?? null }))
      .sort((a, b) => a.account.name.localeCompare(b.account.name));
  });

  return (
    <>
      <PageHeader title="People" note="Everyone who can sign in, from the most access to the least.">
        <Button variant="primary" onClick={() => router.push("/people/new")}>
          <Plus className="size-4" />
          Add a person
        </Button>
      </PageHeader>
      {value ? <PeopleByLevel people={value} /> : <LoadState error={error} onRetry={reload} />}
    </>
  );
}

function PeopleByLevel({ people }: { people: Person[] }) {
  const { data, me } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<Level | null>(null);

  const managers = new Set(data.people.filter((p) => p.tone === "mgr").map((p) => p.userId));
  const levelOf = ({ account }: Person): Level =>
    account.role === "employee" && managers.has(account.id) ? "manager" : account.role;
  const words = query.trim().toLowerCase();
  const found = people.filter((p) =>
    [p.account.name, p.account.email, p.employee?.job_title, p.employee?.team_name].join(" ").toLowerCase().includes(words),
  );
  const groups = LEVELS.map((l) => ({ ...l, people: found.filter((p) => levelOf(p) === l.id) }));
  const shown = groups.filter((g) => g.people.length && (!level || g.id === level));

  // the backend keeps the records of super admins from everyone else
  const titleOf = ({ account, employee }: Person) =>
    employee?.job_title ?? (mayManageRole(me, account.role) ? "No employee record" : "Only super admins can see");

  return (
    <div className="pp">
      <nav className="pp-levels pv-panel" aria-label="Access levels">
        <h2>Access levels</h2>
        <button type="button" aria-pressed={!level} onClick={() => setLevel(null)}>
          <span>Everyone</span>
          <small>{found.length}</small>
        </button>
        <ol>
          {groups.map((g, step) => (
            <li key={g.id} data-level={g.id} style={{ "--step": step } as CSSProperties}>
              <button type="button" aria-pressed={level === g.id} onClick={() => setLevel(level === g.id ? null : g.id)}>
                <i aria-hidden />
                <span>{g.name}</span>
                <small>{g.people.length}</small>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="min-w-0">
        <SearchField
          value={query}
          onChange={setQuery}
          label="Search people"
          placeholder="Search name, email or team"
          className="mb-3 min-w-[200px] sm:max-w-[320px]"
        />
        <div className="pp-table pv-panel">
          <table aria-label="People by access level">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="c-title">Job title</th>
                <th scope="col" className="c-team">Team</th>
              </tr>
            </thead>
            {shown.map((g, i) => (
              <tbody key={g.id} data-level={g.id}>
                {i ? (
                  <tr className="pp-gap" aria-hidden>
                    <td colSpan={3} />
                  </tr>
                ) : null}
                <tr className="pp-group">
                  <th colSpan={3} scope="rowgroup">
                    <div>
                      <i aria-hidden />
                      {g.name}
                      <small className="count">{g.people.length}</small>
                      <small>{g.note}</small>
                    </div>
                  </th>
                </tr>
                {g.people.map((p) => {
                  const href = `/people/${p.account.id}`;
                  return (
                    <tr
                      key={p.account.id}
                      onClick={(event) => {
                        if (!(event.target as Element).closest("a")) router.push(href);
                      }}
                    >
                      <td>
                        <div className="pp-who" {...withInitials(p.account.name)}>
                          <span>
                            <Link href={href}>{p.account.name}</Link>
                            <small className="title">{titleOf(p)}</small>
                            <small title={p.account.email}>{p.account.email}</small>
                          </span>
                          {p.account.is_active ? null : <Tag>No access</Tag>}
                        </div>
                      </td>
                      <td className="c-title" title={titleOf(p)}>{titleOf(p)}</td>
                      <td className="c-team" title={p.employee?.team_name ?? undefined}>{p.employee?.team_name ?? "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
          {shown.length ? null : <p className="px-5 py-10 text-center text-[14px] text-(--soft)">Nobody matches.</p>}
        </div>
      </div>
    </div>
  );
}
