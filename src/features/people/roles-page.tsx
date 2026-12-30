"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLoaded } from "@/shared/lib/use-loaded";
import { Button } from "@/shared/ui/button";
import { LoadState } from "@/shared/ui/load-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Tag } from "@/shared/ui/tag";
import { loadRoleList } from "./person-page";

/** Settings of a super admin: every role, and the way to a new role or a new user. */
export function RolesPage() {
  const router = useRouter();
  const { value, error, reload } = useLoaded("roles", loadRoleList);
  return (
    <>
      <PageHeader title="Settings" note="Roles decide what people can see and do. Everyone can use their own profile and leave.">
        <Button onClick={() => router.push("/people/new")}>Create a user</Button>
        <Button variant="primary" onClick={() => router.push("/people/roles/new")}>
          <Plus className="size-4" />
          Create a role
        </Button>
      </PageHeader>
      {!value ? (
        <LoadState error={error} onRetry={reload} />
      ) : (
        <div className="pp-table pp-rolelist pv-panel">
          <table aria-label="Roles">
            <thead>
              <tr>
                <th scope="col">Role</th>
                <th scope="col" className="c-note">What it is for</th>
                <th scope="col" className="c-count">People</th>
                <th scope="col" className="c-edit">
                  <span className="sr-only">Change</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {value.map((role) => {
                const href = `/people/roles/${role.value}`;
                return (
                  <tr
                    key={role.value}
                    onClick={(event) => {
                      if (!(event.target as Element).closest("a")) router.push(href);
                    }}
                  >
                    <td>
                      <span className="flex items-center gap-2.5">
                        <Link href={href} className="font-semibold text-(--ink)">
                          {role.name}
                        </Link>
                        {role.customId ? null : <Tag>Built-in</Tag>}
                      </span>
                    </td>
                    <td title={role.note}>{role.note || "–"}</td>
                    <td>{role.people}</td>
                    <td>
                      <Link href={href} aria-label={`${role.value === "super_admin" ? "View" : "Edit"} ${role.name}`} className="font-semibold text-(--blue) hover:underline">
                        {role.value === "super_admin" ? "View" : "Edit"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
