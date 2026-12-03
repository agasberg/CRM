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
  | "current_suppliers"
  | "customer_since"
  | "last_contact_on"
  | "comment"
  | "key_info"
  | "sales_12m_amount"
  | "sales_24m_amount"
  | "sales_36m_amount"
  | "sales_12m_volume_m3";

type FieldDef = { label: string; aliases: string[] };

export const targetFields: Record<Exclude<TargetField, "ignore">, FieldDef> = {
  name: { label: "Kundenavn", aliases: ["navn", "name", "kunde", "kundenavn", "firma", "firmanavn", "company", "company name", "customer"] },
  website: { label: "Website", aliases: ["website", "web", "hjemmeside", "url", "www"] },
  country: { label: "Land", aliases: ["land", "country", "landekode"] },
  address: { label: "Adresse (deles i gade, postnr. og by)", aliases: ["adresse", "address", "fuld adresse", "full address"] },
  street: { label: "Gade", aliases: ["gade", "vej", "street", "gadenavn"] },
  postal_code: { label: "Postnr.", aliases: ["postnr", "postnummer", "post nr", "zip", "postal code", "postcode"] },
  city: { label: "By", aliases: ["by", "city", "town", "postby"] },
  registration_number: {
    label: "CVR / reg.nr.",
    aliases: ["cvr", "cvr nr", "cvr nummer", "company registration number", "registration number", "reg nr", "kvk", "vat", "vat number", "momsnummer", "org nr", "organisationsnummer"],
  },
  customer_number: { label: "Internt kundenummer", aliases: ["kundenummer", "kunde nr", "kundenr", "customer number", "debitor", "debitornummer", "konto"] },
  main_phone: { label: "Hovedtelefon", aliases: ["telefon", "telefonnummer", "tlf", "phone", "phone number", "telephone"] },
  general_email: { label: "Generel e-mail", aliases: ["email", "e mail", "mail", "e mail adresse"] },
  account_manager: { label: "Kundeansvarlig (navn på sælger)", aliases: ["ansvarlig", "ansvarlig sælger", "sælger", "kundeansvarlig", "account manager", "sales rep", "salesperson", "owner"] },
  industry: { label: "Branche", aliases: ["branche", "sector", "segment", "industry"] },
  wood_species: { label: "Træsorter", aliases: ["træsorter", "træsort", "hvilke træsorter bruger de", "wood species", "species"] },
  customer_turnover_amount: { label: "Kundens omsætning", aliases: ["turnover", "omsætning", "revenue", "kundens omsætning"] },
  annual_potential_amount: { label: "Årligt potentiale (beløb)", aliases: ["potentiale", "årligt potentiale", "potential", "annual potential"] },
  annual_potential_m3: {
    label: "Årligt potentiale i m³",
    aliases: ["potential annual consumtion in m3", "potential annual consumption in m3", "potentiale m3", "potentiale i m3", "m3", "volume m3"],
  },
  customer_class: { label: "Kundeklasse (A/B/C)", aliases: ["rating a b c", "rating", "klasse", "kundeklasse", "class", "abc"] },
  status: { label: "Status (Potentiel/Aktiv/Inaktiv)", aliases: ["status", "kundestatus"] },
  market: { label: "Marked / region", aliases: ["marked", "market", "region"] },
  lead_source: { label: "Kundekilde", aliases: ["kundekilde", "kilde", "lead source", "source"] },
  employee_count: { label: "Antal ansatte", aliases: ["ansatte", "antal ansatte", "employees", "number of employees"] },
  current_suppliers: {
    label: "Egen produktion / nuværende leverandører",
    aliases: ["own production suppliers", "leverandør", "leverandører", "nuværende leverandør", "suppliers", "konkurrenter"],
  },
  customer_since: { label: "Kunde siden", aliases: ["kunde siden", "customer since"] },
  last_contact_on: { label: "Seneste besøg / kontakt (dato)", aliases: ["last visit contact", "last visit", "seneste besøg", "sidste besøg", "last contact", "seneste kontakt"] },
  comment: { label: "Kommentar (bliver en note på tidslinjen)", aliases: ["comments", "comment", "kommentar", "kommentarer", "noter", "note", "bemærkninger"] },
  key_info: { label: "Vigtig info og aftaler", aliases: ["vigtig info", "aftaler", "vigtig info og aftaler"] },
  sales_12m_amount: { label: "Vores salg, rullende 12 mdr.", aliases: ["salg 12 mdr", "rullende 12 mdr", "sales 12m", "rolling 12 months"] },
  sales_24m_amount: { label: "Vores salg, rullende 24 mdr.", aliases: ["salg 24 mdr", "rullende 24 mdr", "sales 24m", "rolling 24 months"] },
  sales_36m_amount: { label: "Vores salg, rullende 36 mdr.", aliases: ["salg 36 mdr", "rullende 36 mdr", "sales 36m", "rolling 36 months"] },
  sales_12m_volume_m3: { label: "Købt m³, rullende 12 mdr.", aliases: ["købt m3", "købt m3 12 mdr", "købt m³ 12 mdr", "m3 12 mdr", "volume 12m", "m3 last 12 months", "purchased m3"] },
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
