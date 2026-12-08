"use client";
import { useMessages } from "@/i18n/client";

/** "(påkrævet)" / "(required)" for screen readers, after a field label. */
export function RequiredMark() {
  return <span className="sr-only"> {useMessages().common.required}</span>;
}
