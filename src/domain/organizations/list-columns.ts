/**
 * Optional columns in the customer list. Each user chooses which ones to show,
 * and the choice is remembered in a cookie in their browser.
 * To add a new optional column: add it here and its texts under customers.columns
 * in the dictionaries, then render it in OrganizationList.
 */
export const optionalColumns = ["salg12", "salg24", "salg36", "m3_12"] as const;

export type OptionalColumn = (typeof optionalColumns)[number];

export const listColumnsCookie = "kunder_kolonner";

/** Shown until the user changes the choice. */
export const defaultColumns: OptionalColumn[] = ["salg12"];

/** Reads the cookie value ("salg12,salg36"). Unknown names are ignored; no cookie gives the default. */
export function parseColumns(value: string | undefined | null): OptionalColumn[] {
  if (value === undefined || value === null) return [...defaultColumns];
  return normalizeColumns(value.split(","));
}

/** Keeps known names only, without duplicates, in the fixed order of optionalColumns. */
export function normalizeColumns(names: unknown[]): OptionalColumn[] {
  const wanted = new Set(names.filter((n): n is string => typeof n === "string").map((n) => n.trim()));
  return optionalColumns.filter((c) => wanted.has(c));
}
