"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteRole, loadPermissions, saveBuiltInRole, saveRole, type PermissionInfo } from "@/shared/api/people";
import type { Permission } from "@/shared/lib/access";
import { plural } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { SelectField } from "@/shared/ui/select";
import { orNobody } from "@/features/recruitment/dialogs/shared";
import { AccessGrid, ticked, unticked } from "./access-grid";
import { loadRoleList, type RoleChoice } from "./person-page";

/** Creates a role (no id), or changes one. Super admins always have full access, so that role can only be read. */
export function RolePage({ id }: { id?: string }) {
  const { value, error, reload } = useLoaded(id ?? "new", async () => {
    const [choices, catalog] = await Promise.all([loadRoleList(), loadPermissions()]);
    return { choices, catalog };
  });
  const choices = value?.choices;
  const role = choices?.find((c) => c.value === id);
  return (
    <div className="pv-form">
      <Link href="/people/roles" className="pv-back">
        ← Roles
      </Link>
      {!value || !choices ? (
        <LoadState error={error} onRetry={reload} />
      ) : id && !role ? (
        <EmptyState title="This Role Does Not Exist" note="Choose another one under Settings." />
      ) : (
        <>
          <h1>{role?.name ?? "Create a Role"}</h1>
          <p className="mt-1 mb-5 text-[14px] text-(--soft)">
            {!role
              ? "Give it a name and choose what people with it can do."
              : `${plural(role.people ?? 0, "person", "people")} with this role.${role.value === "super_admin" ? " Super admins always have full access." : role.customId ? "" : " It is built in, so its name stays."}`}
          </p>
          {role?.value === "super_admin" ? (
            <AccessGrid catalog={value.catalog} chosen={[]} included={role.powers} />
          ) : (
            <RoleForm role={role} choices={choices} catalog={value.catalog} />
          )}
        </>
      )}
    </div>
  );
}

function RoleForm({ role, choices, catalog }: { role?: RoleChoice; choices: RoleChoice[]; catalog: PermissionInfo[] }) {
  const { openDialog, reload } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const router = useRouter();
  const [name, setName] = useState(role?.name ?? "");
  const [note, setNote] = useState(role?.note ?? "");
  // a new role starts with what an employee has
  const [powers, setPowers] = useState<Permission[]>((role ?? choices.find((c) => c.value === "employee"))?.powers ?? []);
  const [copied, setCopied] = useState("employee");
  const [nameError, setNameError] = useState("");

  const builtIn = !!role && !role.customId;
  const people = role?.people ?? 0;
  const added = powers.filter((p) => !role?.powers.includes(p));
  const removed = role?.powers.filter((p) => !powers.includes(p)) ?? [];
  /** Only HR logs calls, so no other role can have it. */
  const hidden: Permission[] = role?.value === "hr" ? [] : ["calls.create"];
  const names = (keys: Permission[]) =>
    catalog.filter((p) => keys.includes(p.key)).map((p) => `${{ read: "see", create: "add", update: "change", delete: "remove" }[p.action]} ${p.area_name.toLowerCase()}`).join(", ");
  /** Seeing everything, apart from what is private: that is ticked by hand. */
  const viewOnly = () => {
    const keys = catalog
      .filter((p) => p.action === "read" && !["personal_details", "calls", "confidential_feedback"].includes(p.area))
      .map((p) => p.key);
    setPowers(ticked([], keys, catalog));
  };

  const save = () =>
    submit(async () => {
      if (builtIn) await saveBuiltInRole(role.role, powers);
      else await saveRole(role?.customId ?? null, { name: name.trim(), description: note.trim(), permissions: powers });
      await reload();
      router.push("/people/roles");
    }, role ? "Role saved" : "Role created");

  const askFirst = () => {
    if (!name.trim()) return setNameError("Add a name.");
    if (!people || !(added.length || removed.length)) return save();
    openDialog(
      <ConfirmDialog
        title={`Change Access for ${plural(people, "person", "people")}?`}
        note={[added.length && `They get: ${names(added)}.`, removed.length && `They lose: ${names(removed)}.`].filter(Boolean).join(" ")}
        confirmLabel="Change Access"
        onConfirm={save}
      />,
    );
  };

  return (
    <form
      noValidate
      onInput={() => setError("")}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) askFirst();
      }}
    >
      {builtIn ? null : (
      <section>
        <h3>Role</h3>
        <TextField
          required
          label="Name"
          maxLength={60}
          value={name}
          error={nameError}
          onChange={(value) => {
            setName(value);
            setNameError("");
          }}
        />
        <TextField label="What it is for" maxLength={200} value={note} onChange={setNote} />
        {role ? null : (
          <SelectField
            label="Start from"
            value={copied}
            onChange={(value) => {
              setCopied(value);
              setPowers(unticked(choices.find((c) => c.value === value)?.powers ?? [], hidden, catalog));
            }}
            options={[orNobody("Only what everyone has"), ...choices.filter((c) => c.powers.length || c.value === "employee").map((c) => ({ value: c.value, label: `A copy of ${c.name}` }))]}
          />
        )}
      </section>
      )}
      <section aria-label="Access">
        <h3>
          Access
          <Button onClick={viewOnly}>View Only</Button>
        </h3>
        <AccessGrid catalog={catalog} chosen={powers} hidden={hidden} onChange={setPowers} />
      </section>
      {role && !builtIn ? (
        <section>
          <h3>Delete This Role</h3>
          {people ? (
            <p>Give the people with this role another one first.</p>
          ) : (
            <div>
              <Button
                variant="danger"
                onClick={() =>
                  openDialog(
                    <ConfirmDialog
                      title={`Delete the ${role.name} Role?`}
                      note="Nobody has it. This cannot be undone."
                      confirmLabel="Delete Role"
                      onConfirm={() =>
                        submit(async () => {
                          await deleteRole(role.value);
                          router.push("/people/roles");
                        }, "Role deleted")
                      }
                    />,
                  )
                }
              >
                Delete Role
              </Button>
            </div>
          )}
        </section>
      ) : null}
      <div className="send">
        <p role="alert" className="text-(--st-danger)">
          {error || (added.includes("leave_balances.update") ? "People with this role can change anyone's leave balance and the leave policy." : "")}
        </p>
        <div>
          <Button onClick={() => router.push("/people/roles")}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {role ? "Save Role" : "Create Role"}
          </Button>
        </div>
      </div>
    </form>
  );
}
