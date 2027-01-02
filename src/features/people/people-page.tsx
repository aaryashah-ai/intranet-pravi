"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { SearchField } from "@/shared/ui/search-field";
import { Tag } from "@/shared/ui/tag";
import { can, mayManageRole } from "@/shared/lib/access";
import { loadAccounts, loadEmployees, type Account, type Employee } from "@/shared/api/people";
import { withInitials } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";

/** An account, with the employee record that belongs to it. */
interface Person {
  account: Account;
  employee: Employee | null;
}

/** Everyone with an account. The only way into the intranet is to be added here. */
export function PeoplePage() {
  const router = useRouter();
  const { me } = useApp();
  const [query, setQuery] = useState("");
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
        <SearchField value={query} onChange={setQuery} label="Search people" placeholder="Name, email, team or role" className="w-full sm:w-[260px]" />
        {can(me, "people.create") ? (
          <Button variant="primary" onClick={() => router.push("/people/new")}>
            <Plus className="size-4" />
            Add a Person
          </Button>
        ) : null}
      </PageHeader>
      {value ? <PeopleTable people={value} query={query} /> : <LoadState error={error} onRetry={reload} />}
    </>
  );
}

function PeopleTable({ people, query }: { people: Person[]; query: string }) {
  const { data, me } = useApp();
  const router = useRouter();
  // Managers are not a role: they are employees who lead a team or have people reporting to them
  const managers = new Set(data.people.filter((p) => p.tone === "mgr").map((p) => p.userId));
  const isManager = ({ account }: Person) => account.role === "employee" && !account.custom_role_id && managers.has(account.id);
  const created = [...new Map(people.map(({ account: a }) => [a.custom_role_id, a.custom_role_name]))]
    .flatMap(([id, name]) => (id && name ? [{ id, name }] : []))
    .sort((a, b) => a.name.localeCompare(b.name));

  /** Highest first. */
  const groups = [
    { name: "Super Admins", people: people.filter((p) => p.account.role === "super_admin") },
    { name: "Admins", people: people.filter((p) => p.account.role === "admin") },
    { name: "HR", people: people.filter((p) => p.account.role === "hr") },
    ...created.map(({ id, name }) => ({ name, people: people.filter((p) => p.account.custom_role_id === id) })),
    { name: "Managers", people: people.filter(isManager) },
    { name: "Employees", people: people.filter((p) => p.account.role === "employee" && !p.account.custom_role_id && !isManager(p)) },
  ];
  const words = query.trim().toLowerCase();
  const shown = groups
    .map((g) => ({
      ...g,
      people: g.people.filter((p) =>
        [p.account.name, p.account.email, p.employee?.job_title, p.employee?.team_name, g.name].join(" ").toLowerCase().includes(words),
      ),
    }))
    .filter((g) => g.people.length);

  // the backend keeps the records of super admins from everyone else
  const titleOf = ({ account, employee }: Person) =>
    employee?.job_title ?? (mayManageRole(me, account.role) ? "No employee record" : "Only super admins can see");

  return (
    <div className="pp-table pv-panel">
      <table aria-label="People, from the most access to the least">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col" className="c-title">Job Title</th>
            <th scope="col" className="c-team">Team</th>
          </tr>
        </thead>
        {shown.map((g) => (
          <tbody key={g.name}>
            <tr className="pp-group">
              <th colSpan={3} scope="rowgroup">
                {g.name} ({g.people.length})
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
                        <small>{titleOf(p)}</small>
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
  );
}
