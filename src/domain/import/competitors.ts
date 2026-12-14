/**
 * Import: reading competitors from a spreadsheet cell, e.g.
 *   "Konkurrent 1, Konkurrent 3"           → known: Konkurrent 1 + 3
 *   "Egen produktion + Konkurrent 2"       → known: Konkurrent 2 + own production
 *   "Ved ikke" / "?"                       → don't know
 *   "Ingen" / "Kun os"                     → we are the sole supplier
 * Names are matched against the active competitors in Indstillinger, ignoring
 * case, accents and extra spaces. Whatever is not recognised is reported, and
 * the whole cell is always kept in "Bemærkning om leverandører".
 *
 * To teach the import a new word, add it to the lists below.
 */
import type { CompetitorStatus } from "@/domain/organizations/competitors";

export type CompetitorChoice = { id: string; name: string };

export type ParsedCompetitors = {
  competitor_status: CompetitorStatus | null;
  competitor_ids: string[];
  own_production: boolean;
  /** Parts of the cell that were not recognised. */
  unknown: string[];
};

const OWN = ["egen produktion", "egenproduktion", "egen prod", "own production", "in house production", "inhouse production", "in house", "inhouse"];
const DONT_KNOW = ["ved ikke", "ikke kendt", "ukendt", "unknown", "dont know", "do not know", "not known", "n a", "na"];
const SOLE = ["ingen", "ingen andre", "kun os", "eneleverandør", "vi er eneleverandør", "none", "only us", "sole supplier", "no other"];
/** Little words between names that carry no meaning on their own. */
const FILLER = new Set(["og", "and", "samt", "plus", "fra", "from", "ca", "approx", "evt", "mest", "mostly", "lidt", "some"]);

/** Lower case, no accents (æ, ø and å are kept: é → e, ö → o), punctuation as spaces. */
export function foldText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’'`]/g, "")
    .replace(/å/g, "\u0001")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0001/g, "å")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phrase = (p: string) => new RegExp(`(^| )${escapeRe(p)}( |$)`);

export function parseCompetitorText(cell: string, competitors: CompetitorChoice[]): ParsedCompetitors {
  const none: ParsedCompetitors = { competitor_status: null, competitor_ids: [], own_production: false, unknown: [] };
  if (!cell.trim()) return none;
  if (/^\s*\?+\s*$/.test(cell)) return { ...none, competitor_status: "unknown" };

  let rest = ` ${foldText(cell)} `;
  const take = (p: string) => {
    if (!p) return false;
    const re = phrase(p);
    if (!re.test(rest)) return false;
    rest = rest.replace(new RegExp(` ${escapeRe(p)} `, "g"), "  ");
    return true;
  };

  // Longest names first, so "Nordisk Trælast Syd" wins over "Nordisk Trælast".
  const ids: { id: string; at: number }[] = [];
  const original = ` ${foldText(cell)} `;
  for (const c of [...competitors].sort((a, b) => foldText(b.name).length - foldText(a.name).length)) {
    const name = foldText(c.name);
    const at = original.indexOf(` ${name} `);
    if (take(name)) ids.push({ id: c.id, at });
  }
  const own = OWN.some((w) => take(foldText(w)));
  const dontKnow = DONT_KNOW.some((w) => take(foldText(w)));
  const sole = SOLE.some((w) => take(foldText(w)));

  // What is left, split back into the cell's own parts, for the report.
  const leftover = cell
    .split(/[,;/+\n]|\s+(?:og|and|&)\s+/i)
    .map((part) => part.trim())
    .filter((part) => {
      const words = foldText(part).split(" ").filter((w) => w && !FILLER.has(w) && !/^\d+$/.test(w));
      return words.length > 0 && words.some((w) => rest.includes(` ${w} `));
    });

  const found = ids.sort((a, b) => a.at - b.at).map((x) => x.id);
  if (found.length || own) return { competitor_status: "known", competitor_ids: found, own_production: own, unknown: leftover };
  if (dontKnow) return { ...none, competitor_status: "unknown", unknown: leftover };
  if (sole) return { ...none, competitor_status: "sole_supplier", unknown: leftover };
  return { ...none, unknown: leftover };
}
