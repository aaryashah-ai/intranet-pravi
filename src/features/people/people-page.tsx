"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { DataTable, sortRows, type Column, type SortState } from "@/shared/ui/data-table";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { paginate, Pagination } from "@/shared/ui/pagination";
import { SearchField } from "@/shared/ui/search-field";
import { MUTED } from "@/shared/ui/styles";
import { Tag } from "@/shared/ui/tag";
import { mayManageRole, ROLE_NAMES } from "@/shared/lib/access";
import { loadAccounts, loadEmployees, type Account, type Employee } from "@/shared/api/people";
import { plural, withInitials } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useApp } from "@/shared/store/app-store";

const PAGE_SIZE = 20;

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
    return accounts.map((account): Person => ({ account, employee: byUser.get(account.id) ?? null }));
  });

  return (
    <>
      <PageHeader title="People" note="People sign in with the company email you add here. What they can do is up to their role and permissions.">
        <Button variant="primary" onClick={() => router.push("/people/new")}>
          <Plus className="size-4" />
          Add a person
        </Button>
      </PageHeader>
      {value ? <PeopleTable people={value} onOpen={(person) => router.push(`/people/${person.account.id}`)} /> : <LoadState error={error} onRetry={reload} />}
    </>
  );
}

function PeopleTable({ people, onOpen }: { people: Person[]; onOpen: (person: Person) => void }) {
  const { me } = useApp();
  // the backend keeps the records of super admins from everyone else
  const hidesRecord = (account: Account) => !mayManageRole(me, account.role);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);

  const columns: Column<Person>[] = [
    {
      id: "name",
      header: "Name",
      minWidth: 180,
      sortValue: (p) => p.account.name.toLowerCase(),
      cell: (p) => (
        <span className="flex min-w-0 items-center gap-2">
          <span {...withInitials(p.account.name)} className="truncate font-medium">
            {p.account.name}
          </span>
          {p.account.is_active ? null : <Tag>No access</Tag>}
        </span>
      ),
    },
    {
      id: "title",
      header: "Job title",
      width: 170,
      showFrom: "2xl",
      sortValue: (p) => p.employee?.job_title ?? "",
      cell: (p) => <span className={MUTED}>{p.employee?.job_title ?? (hidesRecord(p.account) ? "Only super admins can see" : "No employee record")}</span>,
    },
    {
      id: "team",
      header: "Team",
      width: 150,
      showFrom: "4xl",
      sortValue: (p) => p.employee?.team_name ?? "",
      cell: (p) => <span className={MUTED}>{p.employee?.team_name ?? "–"}</span>,
    },
    {
      id: "role",
      header: "Role",
      width: 120,
      sortValue: (p) => p.account.role,
      cell: (p) => <span className={MUTED}>{ROLE_NAMES[p.account.role]}</span>,
    },
  ];
  const found = people.filter((p) =>
    [p.account.name, p.account.email, p.employee?.job_title, p.employee?.team_name]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const view = paginate(sortRows(found, columns, sort), page, PAGE_SIZE);

  return (
    <>
      <SearchField
        value={query}
        onChange={setQuery}
        label="Search people"
        placeholder="Search name, email or team"
        className="mb-3 min-w-[200px] sm:max-w-[300px]"
      />
      <DataTable
        label="People"
        columns={columns}
        rows={view.rows}
        getRowId={(p) => p.account.id}
        sort={sort}
        onSortChange={setSort}
        onRowClick={onOpen}
        empty={<span className={MUTED}>Nobody matches.</span>}
        footer={
          <>
            <span>{plural(found.length, "person", "people")}</span>
            {view.pages > 1 ? <Pagination page={view.page} pages={view.pages} onPageChange={setPage} /> : null}
          </>
        }
      />
    </>
  );
}
