import type { Messages } from "@/i18n/messages";
import type { ListParams } from "./list-params";

/** The customer list's search and filters in words, e.g. "Klasse A · Søgning: "fyr"". Used in Excel exports. */
export function describeListFilters(m: Messages, params: ListParams, users: { id: string; full_name: string }[]): string {
  const t = m.customers.filterText;
  return [
    params.q && t.search(params.q),
    params.ansvarlig && t.manager(users.find((u) => u.id === params.ansvarlig)?.full_name ?? "?"),
    params.klasse && t.customerClass(m.labels.customerClass[params.klasse as "A" | "B" | "C"]),
    params.status && t.status(m.labels.organizationStatus[params.status as "prospect" | "active" | "inactive"]),
    params.marked && t.market(params.marked),
    params.besoeg && t.visit(t.visitState[params.besoeg]),
    params.koncern && t.oneGroup,
  ].filter(Boolean).join(" · ");
}
