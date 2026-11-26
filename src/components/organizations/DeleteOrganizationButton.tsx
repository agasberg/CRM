"use client";
import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { deleteOrganization } from "@/app/(app)/kunder/actions";

export function DeleteOrganizationButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmButton
      label="Slet"
      icon={<Trash2 size={18} aria-hidden />}
      title={`Slet ${name}?`}
      body={<p>Kunden flyttes til papirkurven og kan gendannes af en administrator i 30 dage.</p>}
      confirmLabel="Slet kunde"
      onConfirm={() => deleteOrganization(id)}
    />
  );
}
