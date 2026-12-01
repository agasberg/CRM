/**
 * Import: reading .xlsx and .csv files in the browser.
 * The file never leaves the user's computer until the rows have been
 * checked and the user presses "Importér".
 */
import type { Cell } from "./values";
import { cellText } from "./values";

export type Sheet = {
  name: string;
  headers: string[];
  /** Data rows (below the header row), with the Excel row number. */
  rows: { excelRow: number; cells: Cell[] }[];
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** ExcelJS cell values can be rich text, hyperlinks, formulas or errors. */
function toCell(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
    if ("result" in o) return toCell(o.result);
    if ("text" in o) return toCell(o.text);
    if ("error" in o) return null;
  }
  return String(v);
}

/** The header row is the first row with at least two filled cells. */
function splitHeader(name: string, all: { excelRow: number; cells: Cell[] }[]): Sheet {
  const headerAt = all.findIndex((r) => r.cells.filter((c) => cellText(c) !== "").length >= 2);
  if (headerAt < 0) return { name, headers: [], rows: [] };
  const raw = all[headerAt].cells.map((c) => cellText(c));
  // Drop empty trailing header columns.
  let width = raw.length;
  while (width > 0 && raw[width - 1] === "") width--;
  const headers = raw.slice(0, width);
  const rows = all.slice(headerAt + 1).map((r) => ({ excelRow: r.excelRow, cells: headers.map((_, i) => r.cells[i] ?? null) }));
  return { name, headers, rows };
}

export async function readWorkbook(file: File): Promise<Sheet[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Filen er større end 10 MB.");
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return [await readCsv(file)];
  if (!lower.endsWith(".xlsx")) {
    throw new Error("Kun .xlsx og .csv kan importeres. Gem filen som Excel-projektmappe (.xlsx) og prøv igen.");
  }
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error("Filen kunne ikke læses. Er den beskadiget eller beskyttet med adgangskode?");
  }
  const sheets: Sheet[] = [];
  wb.eachSheet((ws) => {
    if (ws.state && ws.state !== "visible") return; // skip hidden sheets
    const all: { excelRow: number; cells: Cell[] }[] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      all.push({ excelRow: rowNumber, cells: values.map(toCell) });
    });
    sheets.push(splitHeader(ws.name, all));
  });
  return sheets;
}

async function readCsv(file: File): Promise<Sheet> {
  const buffer = await file.arrayBuffer();
  let text = new TextDecoder("utf-8").decode(buffer);
  // Excel on Windows often saves CSV as Windows-1252 (æ, ø, å break in UTF-8).
  if (text.includes("�")) text = new TextDecoder("windows-1252").decode(buffer);
  const Papa = (await import("papaparse")).default;
  const result = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: "greedy" });
  const all = result.data.map((cells, i) => ({ excelRow: i + 1, cells: cells as Cell[] }));
  return splitHeader(file.name.replace(/\.(csv|txt)$/i, ""), all);
}
