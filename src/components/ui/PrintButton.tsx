"use client";
import { Printer } from "lucide-react";
import { Button } from "./Button";

/** Opens the browser's print dialog (choose "Gem som PDF" there to get a PDF). */
export function PrintButton({ label = "Udskriv / gem som PDF" }: { label?: string }) {
  return (
    <Button icon={<Printer size={18} aria-hidden />} onClick={() => window.print()}>
      {label}
    </Button>
  );
}
