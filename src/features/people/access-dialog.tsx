"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { PERMISSION_GROUPS, PERMISSION_NAMES, ROLE_NAMES, type Permission } from "@/shared/lib/access";
import type { AccountRole } from "@/shared/lib/types";
import { useApp } from "@/shared/store/app-store";
import { AccessList } from "./access-list";

interface AccessDialogProps {
  name: string;
  role: AccountRole;
  /** What the role comes with. Shown, but it cannot be changed. */
  included: Permission[];
  /** What the role does not come with. */
  powers: Permission[];
  given: Permission[];
  onDone: (given: Permission[]) => void;
}

/** Lets a super admin give one person more than their role. The person's page saves it. */
export function AccessDialog({ name, role, included, powers, given, onDone }: AccessDialogProps) {
  const { openDialog } = useApp();
  const [chosen, setChosen] = useState(given);
  const groups = PERMISSION_GROUPS.map((g) => ({ ...g, powers: g.powers.filter((p) => powers.includes(p)) })).filter((g) => g.powers.length);

  return (
    <Dialog title="Additional access" note={`Choose what ${name || "this person"} can do on top of the ${ROLE_NAMES[role]} role.`}>
      <DialogForm
        submitLabel="Done"
        onSubmit={() => {
          onDone(chosen);
          openDialog(null);
        }}
      >
        {included.length ? <AccessList included label={`Already included with ${ROLE_NAMES[role]}`} powers={included} /> : null}
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3 className="mb-1 text-[13px] font-semibold text-foreground/55">{group.title}</h3>
            <ul className="divide-y divide-foreground/[0.07]">
              {group.powers.map((power) => {
                const on = chosen.includes(power);
                return (
                  <li key={power} className="flex min-h-[48px] items-center justify-between gap-3 py-1.5 text-[14px]">
                    {PERMISSION_NAMES[power]}
                    <Button
                      variant={on ? "primary" : "secondary"}
                      aria-pressed={on}
                      aria-label={`Add: ${PERMISSION_NAMES[power]}`}
                      onClick={() => setChosen(on ? chosen.filter((p) => p !== power) : [...chosen, power])}
                      className="w-[92px]"
                    >
                      {on ? <Check aria-hidden className="size-3.5" /> : <Plus aria-hidden className="size-3.5" />}
                      {on ? "Added" : "Add"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </DialogForm>
    </Dialog>
  );
}
