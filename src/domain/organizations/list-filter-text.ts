import { customerClassLabel, organizationStatusLabel } from "@/i18n/da";
import type { ListParams, visitFilters } from "./list-params";

const visitFilterLabel: Record<keyof typeof visitFilters, string> = {
  forfalden: "Forfalden",
  aldrig: "Aldrig besøgt",
  snart: "Snart",
  iorden: "I orden",
  ingen: "Ingen faste besøg",
};

/** The customer list's search and filters in words, e.g. "Klasse A · Søgning: "fyr"". Used in Excel exports. */
export function describeListFilters(params: ListParams, users: { id: string; full_name: string }[]): string {
  return [
    params.q && `Søgning: "${params.q}"`,
    params.ansvarlig && `Kundeansvarlig: ${users.find((u) => u.id === params.ansvarlig)?.full_name ?? "?"}`,
    params.klasse && `Klasse ${customerClassLabel[params.klasse as "A" | "B" | "C"]}`,
    params.status && `Status: ${organizationStatusLabel[params.status as "prospect" | "active" | "inactive"]}`,
    params.marked && `Marked: ${params.marked}`,
    params.besoeg && `Besøg: ${visitFilterLabel[params.besoeg]}`,
    params.koncern && "Én koncern",
  ].filter(Boolean).join(" · ");
}
