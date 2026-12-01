/**
 * Writes tests/fixtures/import-eksempel.xlsx: an Excel file with the same
 * layout as the real customer overview (one tab per market), filled with
 * FICTIONAL customers and some deliberate problems to test the import:
 * a row without a name, a duplicate, a bad e-mail, an unknown seller,
 * an unreadable date and an address that cannot be split.
 *
 *   npx tsx scripts/generate-import-sample.mts
 */
import ExcelJS from "exceljs";
import { fakeCustomers } from "./lib/fake-customers.mts";

const headers = [
  "Navn", "website", "Land", "Adresse", "Company registration number", "Telefonnummer", "email", "Ansvarlig sælger",
  "Sector", "Hvilke træsorter bruger de?", "Turnover", "Potential annual consumtion in m3", "Rating           A-B-C",
  "Own Production / Suppliers", "Frequency", "Last visit / contact", "Comments",
];

const wb = new ExcelJS.Workbook();
const customers = fakeCustomers(2026, { Danmark: 25, Benelux: 25, Sverige: 10 });

for (const market of ["Danmark", "Benelux", "Sverige"] as const) {
  const ws = wb.addWorksheet(market);
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true };
  const rows = customers.filter((c) => c.market === market);
  for (const c of rows) {
    ws.addRow([c.name, c.website, c.country, c.address, c.registration, c.phone, c.email, c.seller, c.sector, c.species,
      c.turnover, c.m3, c.rating, c.production, c.frequency, c.lastContact, c.comment]);
  }
  if (market === "Benelux") {
    // Deliberate problems
    ws.addRow(["", "noname.nl", "Nederland", "Straat 1, 1000 AA Amsterdam"]);
    ws.addRow([rows[0].name.toUpperCase(), "", rows[0].country, rows[0].address, rows[0].registration]);
    ws.addRow(["Testbedrijf Fout B.V.", "", "Nederland", "Bedrijventerrein De Hoek", "", "", "ikke-en-mail", "Jan Ukendt", "Kozijnen", "Eiken", "veel", "", "X", "", "", "snart", ""]);
  }
  ws.columns.forEach((col) => { col.width = 22; });
}

await wb.xlsx.writeFile("tests/fixtures/import-eksempel.xlsx");
console.log(`Skrev tests/fixtures/import-eksempel.xlsx (${customers.length + 3} rækker, opdigtede data)`);
