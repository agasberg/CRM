"use client";
import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { deleteOrganization } from "@/app/[lang]/(app)/kunder/actions";
import { useMessages } from "@/i18n/client";

export function DeleteOrganizationButton({ id, name }: { id: string; name: string }) {
  const m = useMessages();
  const t = m.card.page;
  return (
    <ConfirmButton
      label={m.common.delete}
      icon={<Trash2 size={18} aria-hidden />}
      title={t.deleteTitle(name)}
      body={<p>{t.deleteBody}</p>}
      confirmLabel={t.deleteConfirm}
      onConfirm={() => deleteOrganization(id)}
    />
  );
}
