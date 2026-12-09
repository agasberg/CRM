/**
 * Import: the CRM fields a spreadsheet column can be mapped to, and the
 * automatic mapping from column headers.
 *
 * To teach the import a new column name, add it to `aliases` below.
 * Aliases are compared after normalisation (lower case, no punctuation,
 * single spaces), so "Rating           A-B-C" matches "rating a b c".
 */

export type TargetField =
  | "ignore"
  | "name"
  | "website"
  | "country"
  | "address"
  | "street"
  | "postal_code"
  | "city"
  | "registration_number"
  | "customer_number"
  | "main_phone"
  | "general_email"
  | "account_manager"
  | "industry"
  | "wood_species"
  | "customer_turnover_amount"
  | "annual_potential_amount"
  | "annual_potential_m3"
  | "customer_class"
  | "status"
  | "market"
  | "lead_source"
  | "employee_count"
  | "competitors"
  | "current_suppliers"
  | "customer_since"
  | "last_contact_on"
  | "comment"
  | "key_info"
  | "sales_12m_amount"
  | "sales_24m_amount"
  | "sales_36m_amount"
  | "sales_12m_volume_m3";

/** Header names we recognise. The labels shown to people are in src/i18n (importer.fields). */
type FieldDef = { aliases: string[] };

export const targetFields: Record<Exclude<TargetField, "ignore">, FieldDef> = {
  name: { aliases: ["navn", "name", "kunde", "kundenavn", "firma", "firmanavn", "company", "company name", "customer"] },
  website: { aliases: ["website", "web", "hjemmeside", "url", "www"] },
  country: { aliases: ["land", "country", "landekode"] },
  address: { aliases: ["adresse", "address", "fuld adresse", "full address"] },
  street: { aliases: ["gade", "vej", "street", "gadenavn"] },
  postal_code: { aliases: ["postnr", "postnummer", "post nr", "zip", "postal code", "postcode"] },
  city: { aliases: ["by", "city", "town", "postby"] },
  registration_number: {
    aliases: ["cvr", "cvr nr", "cvr nummer", "company registration number", "registration number", "reg nr", "kvk", "vat", "vat number", "momsnummer", "org nr", "organisationsnummer"],
  },
  customer_number: { aliases: ["kundenummer", "kunde nr", "kundenr", "customer number", "debitor", "debitornummer", "konto"] },
  main_phone: { aliases: ["telefon", "telefonnummer", "tlf", "phone", "phone number", "telephone"] },
  general_email: { aliases: ["email", "e mail", "mail", "e mail adresse"] },
  account_manager: { aliases: ["ansvarlig", "ansvarlig sælger", "sælger", "kundeansvarlig", "account manager", "sales rep", "salesperson", "owner"] },
  industry: { aliases: ["branche", "sector", "segment", "industry"] },
  wood_species: { aliases: ["træsorter", "træsort", "hvilke træsorter bruger de", "wood species", "species"] },
  customer_turnover_amount: { aliases: ["turnover", "omsætning", "revenue", "kundens omsætning"] },
  annual_potential_amount: { aliases: ["potentiale", "årligt potentiale", "potential", "annual potential"] },
  annual_potential_m3: {
    aliases: ["potential annual consumtion in m3", "potential annual consumption in m3", "potentiale m3", "potentiale i m3", "m3", "volume m3"],
  },
  customer_class: { aliases: ["rating a b c", "rating", "klasse", "kundeklasse", "class", "abc"] },
  status: { aliases: ["status", "kundestatus"] },
  market: { aliases: ["marked", "market", "region"] },
  lead_source: { aliases: ["kundekilde", "kilde", "lead source", "source"] },
  employee_count: { aliases: ["ansatte", "antal ansatte", "employees", "number of employees"] },
  /** Fase 15: names are matched to the list in Indstillinger; the text is also kept as the note. */
  competitors: {
    aliases: ["own production suppliers", "leverandør", "leverandører", "nuværende leverandør", "suppliers", "konkurrenter", "konkurrent", "competitors"],
  },
  current_suppliers: { aliases: ["bemærkning om leverandører", "notes on suppliers", "leverandør bemærkning"] },
  customer_since: { aliases: ["kunde siden", "customer since"] },
  last_contact_on: { aliases: ["last visit contact", "last visit", "seneste besøg", "sidste besøg", "last contact", "seneste kontakt"] },
  comment: { aliases: ["comments", "comment", "kommentar", "kommentarer", "noter", "note", "bemærkninger"] },
  key_info: { aliases: ["vigtig info", "aftaler", "vigtig info og aftaler"] },
  sales_12m_amount: { aliases: ["salg 12 mdr", "rullende 12 mdr", "sales 12m", "rolling 12 months"] },
  sales_24m_amount: { aliases: ["salg 24 mdr", "rullende 24 mdr", "sales 24m", "rolling 24 months"] },
  sales_36m_amount: { aliases: ["salg 36 mdr", "rullende 36 mdr", "sales 36m", "rolling 36 months"] },
  sales_12m_volume_m3: { aliases: ["købt m3", "købt m3 12 mdr", "købt m³ 12 mdr", "m3 12 mdr", "volume 12m", "m3 last 12 months", "purchased m3"] },
};

/**
 * Columns we know about but deliberately skip by default.
 * "Frequency": the visit frequency follows the customer class in the CRM.
 */
const ignoredByDefault = ["frequency", "frekvens"];

/** "Rating           A-B-C" → "rating a b c" */
export function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Suggests a target field for each column. Each target is used at most once. */
export function autoMap(headers: string[]): TargetField[] {
  const used = new Set<TargetField>();
  return headers.map((header) => {
    const h = normalizeHeader(header ?? "");
    if (!h || ignoredByDefault.includes(h)) return "ignore";
    for (const [key, def] of Object.entries(targetFields) as [Exclude<TargetField, "ignore">, FieldDef][]) {
      if (!used.has(key) && def.aliases.some((a) => normalizeHeader(a) === h)) {
        used.add(key);
        return key;
      }
    }
    return "ignore";
  });
}
