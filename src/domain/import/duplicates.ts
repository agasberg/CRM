/**
 * Import: duplicate checks.
 * Against the database: SQL function public.find_duplicate_candidates.
 * Within the file itself: here. The name normalisation mirrors the SQL
 * function app.normalize_company_name (both are tested with the same cases).
 */

const legalForms = new Set([
  "a s", "as", "aps", "a p s", "ab", "a b", "asa", "oy", "gmbh", "bv", "b v", "nv", "n v", "sa", "s a", "sarl", "s a r l",
  "srl", "s r l", "ltd", "limited", "i s", "is", "k s", "ks", "p s", "ps", "ivs", "holding", "co", "kg",
]);

/** "Jensen Vinduer A/S" → "jensen vinduer" */
export function normalizeCompanyName(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  // Remove legal-form tokens of one to four words ("a s", "s a r l").
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    let skipped = false;
    for (const len of [4, 3, 2, 1]) {
      if (i + len <= words.length && legalForms.has(words.slice(i, i + len).join(" "))) {
        i += len;
        skipped = true;
        break;
      }
    }
    if (!skipped) out.push(words[i++]);
  }
  return out.join(" ");
}

export type DuplicateKey = { index: number; name: string; country: string; registration_number: string | null };

/** For each row that repeats an earlier row in the file: index → index of the first occurrence. */
export function findInFileDuplicates(rows: DuplicateKey[]): Map<number, { first: number; by: "registration" | "name" }> {
  const byReg = new Map<string, number>();
  const byName = new Map<string, number>();
  const result = new Map<number, { first: number; by: "registration" | "name" }>();
  for (const r of rows) {
    const regKey = r.registration_number ? `${r.country}:${r.registration_number}` : null;
    const nameKey = normalizeCompanyName(r.name);
    if (regKey && byReg.has(regKey)) result.set(r.index, { first: byReg.get(regKey)!, by: "registration" });
    else if (nameKey && byName.has(nameKey)) result.set(r.index, { first: byName.get(nameKey)!, by: "name" });
    if (regKey && !byReg.has(regKey)) byReg.set(regKey, r.index);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, r.index);
  }
  return result;
}
