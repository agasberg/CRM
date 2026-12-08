"use client";
import { ConfirmButton } from "@/components/ui/ConfirmButton";

export function DemoDialog() {
  return (
    <ConfirmButton
      label="Åbn bekræftelsesdialog"
      title="Slet Eksempel A/S?"
      body={<p>Sådan ser en bekræftelse ud. Esc lukker dialogen.</p>}
      confirmLabel="Slet"
      onConfirm={async () => ({ message: "Dette er kun en demo – intet er slettet." })}
    />
  );
}
