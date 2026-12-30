"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteRole, saveBuiltInRole, saveRole } from "@/shared/api/people";
import { PERMISSION_GROUPS, PERMISSION_NAMES, switchPower, type Permission } from "@/shared/lib/access";
import { plural } from "@/shared/lib/format";
import { useLoaded } from "@/shared/lib/use-loaded";
import { useSubmit } from "@/shared/lib/use-submit";
import { useApp } from "@/shared/store/app-store";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { Switch } from "@/shared/ui/controls";
import { EmptyState } from "@/shared/ui/empty-state";
import { TextField } from "@/shared/ui/field";
import { LoadState } from "@/shared/ui/load-state";
import { SelectField } from "@/shared/ui/select";
import { NOBODY, orNobody } from "@/features/recruitment/dialogs/shared";
import { AccessList } from "./access-list";
import { loadRoleList, type RoleChoice } from "./person-page";

/** Only HR logs calls, so no other role can have it. */
const groupsOf = (role?: RoleChoice) =>
  PERMISSION_GROUPS.map((g) => ({ ...g, powers: g.powers.filter((p) => p !== "calls.log" || role?.value === "hr") }));
/** Access that switches on other access. */
const ALSO: Partial<Record<Permission, string>> = {
  "leave.approve": "Also turns on viewing them.",
  "leave.types": "Also turns on changing balances and the leave policy.",
};
const names = (powers: Permission[]) => powers.map((p) => PERMISSION_NAMES[p].toLowerCase()).join(", ");

/** Creates a role (no id), or changes one. Super admins always have full access, so that role can only be read. */
export function RolePage({ id }: { id?: string }) {
  const { value: choices, error, reload } = useLoaded(id ?? "new", loadRoleList);
  const role = choices?.find((c) => c.value === id);
  return (
    <div className="pv-form">
      <Link href="/people/roles" className="pv-back">
        ← Settings
      </Link>
      {!choices ? (
        <LoadState error={error} onRetry={reload} />
      ) : id && !role ? (
        <EmptyState title="This role does not exist" note="Choose another one under Settings." />
      ) : (
        <>
          <h1>{role?.name ?? "Create a role"}</h1>
          <p className="mt-1 mb-5 text-[14px] text-(--soft)">
            {!role
              ? "Give it a name and choose what people with it can do."
              : `${plural(role.people ?? 0, "person", "people")} with this role.${role.value === "super_admin" ? " Super admins always have full access." : role.customId ? "" : " It is built in, so its name stays."}`}
          </p>
          {role?.value === "super_admin" ? (
            <AccessList included label={`Included with ${role.name}`} powers={role.powers} />
          ) : (
            <RoleForm role={role} choices={choices} />
          )}
        </>
      )}
    </div>
  );
}

function RoleForm({ role, choices }: { role?: RoleChoice; choices: RoleChoice[] }) {
  const { openDialog, reload } = useApp();
  const { busy, error, setError, submit } = useSubmit();
  const router = useRouter();
  const [name, setName] = useState(role?.name ?? "");
  const [note, setNote] = useState(role?.note ?? "");
  const [powers, setPowers] = useState<Permission[]>(role?.powers ?? []);
  const [copied, setCopied] = useState(NOBODY);
  const [nameError, setNameError] = useState("");

  const builtIn = !!role && !role.customId;
  const people = role?.people ?? 0;
  const added = powers.filter((p) => !role?.powers.includes(p));
  const removed = role?.powers.filter((p) => !powers.includes(p)) ?? [];

  const save = () =>
    void submit(async () => {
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
        title={`Change access for ${plural(people, "person", "people")}?`}
        note={[added.length && `They get: ${names(added)}.`, removed.length && `They lose: ${names(removed)}.`].filter(Boolean).join(" ")}
        confirmLabel="Change access"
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
          label="Name"
          maxLength={60}
          value={name}
          error={nameError}
          onChange={(value) => {
            setName(value);
            setNameError("");
          }}
        />
        <TextField label="What it is for (optional)" maxLength={200} value={note} onChange={setNote} />
        {role ? null : (
          <SelectField
            label="Start from"
            value={copied}
            onChange={(value) => {
              setCopied(value);
              setPowers(choices.find((c) => c.value === value)?.powers.filter((p) => p !== "calls.log") ?? []);
            }}
            options={[orNobody("No access"), ...choices.filter((c) => c.powers.length).map((c) => ({ value: c.value, label: `A copy of ${c.name}` }))]}
          />
        )}
      </section>
      )}
      {groupsOf(role).map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h3>{group.title}</h3>
          <p>{group.note}</p>
          <div className="divide-y divide-foreground/[0.07]">
            {group.powers.map((power) => (
              <div key={power} className="flex min-h-[46px] items-center justify-between gap-4 text-[14px]">
                <span>
                  {PERMISSION_NAMES[power]}
                  {ALSO[power] ? <small className="block text-[12.5px] text-(--soft)">{ALSO[power]}</small> : null}
                </span>
                <Switch label={PERMISSION_NAMES[power]} checked={powers.includes(power)} onChange={() => setPowers(switchPower(powers, power))} />
              </div>
            ))}
          </div>
        </section>
      ))}
      {role && !builtIn ? (
        <section>
          <h3>Delete this role</h3>
          {people ? (
            <p>Give the people with this role another one first.</p>
          ) : (
            <div>
              <Button
                variant="danger"
                onClick={() =>
                  openDialog(
                    <ConfirmDialog
                      title={`Delete the ${role.name} role?`}
                      note="Nobody has it. This cannot be undone."
                      confirmLabel="Delete role"
                      onConfirm={() =>
                        void submit(async () => {
                          await deleteRole(role.value);
                          router.push("/people/roles");
                        }, "Role deleted")
                      }
                    />,
                  )
                }
              >
                Delete role
              </Button>
            </div>
          )}
        </section>
      ) : null}
      <div className="send">
        <p role="alert" className="text-(--st-danger)">
          {error || (added.includes("leave.manage") ? "People with this role can change anyone's leave balance and the leave policy." : "")}
        </p>
        <div>
          <Button onClick={() => router.push("/people/roles")}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {role ? "Save role" : "Create role"}
          </Button>
        </div>
      </div>
    </form>
  );
}
