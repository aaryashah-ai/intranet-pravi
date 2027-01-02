"use client";

import { useState } from "react";
import type { PermissionInfo } from "@/shared/api/people";
import type { Permission } from "@/shared/lib/access";
import { useApp } from "@/shared/store/app-store";
import { Dialog, DialogForm } from "@/shared/ui/dialog";
import { AccessGrid } from "./access-grid";

interface AccessDialogProps {
  name: string;
  /** Name of the role. */
  role: string;
  catalog: PermissionInfo[];
  /** What the role comes with. Ticked, and it cannot be changed. */
  included: Permission[];
  given: Permission[];
  onDone: (given: Permission[]) => void;
}

/** Lets a super admin give one person more than their role. The person's page saves it. */
export function AccessDialog({ name, role, catalog, included, given, onDone }: AccessDialogProps) {
  const { openDialog } = useApp();
  const [chosen, setChosen] = useState(given);

  return (
    <Dialog title="Additional Access" note={`Choose what ${name || "this person"} can do on top of the ${role} role. Grey ticks come with it.`}>
      <DialogForm
        submitLabel="Done"
        onSubmit={() => {
          onDone(chosen);
          openDialog(null);
        }}
      >
        {/* only HR logs calls, and that comes with the role */}
        <AccessGrid catalog={catalog} chosen={chosen} included={included} hidden={included.includes("calls.create") ? [] : ["calls.create"]} onChange={setChosen} />
      </DialogForm>
    </Dialog>
  );
}
