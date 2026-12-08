"use client";
import { Printer } from "lucide-react";
import { Button } from "./Button";
import { useMessages } from "@/i18n/client";

/** Opens the browser's print dialog (choose "Gem som PDF" there to get a PDF). */
export function PrintButton({ label }: { label?: string }) {
  const m = useMessages();
  return (
    <Button icon={<Printer size={18} aria-hidden />} onClick={() => window.print()}>
      {label ?? m.common.print}
    </Button>
  );
}
