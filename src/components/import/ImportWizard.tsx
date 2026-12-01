"use client";
import { AlertTriangle, CheckCircle2, CircleSlash, Copy, Download, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Checkbox, Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { cn } from "@/components/ui/cn";
import { autoMap, normalizeHeader, targetFields, type TargetField } from "@/domain/import/fields";
import { findInFileDuplicates } from "@/domain/import/duplicates";
import { readWorkbook, type Sheet } from "@/domain/import/read-file";
import { buildRow, isEmptyRow, type BuiltRow, type ImportOptions, type SheetSettings, type User } from "@/domain/import/rows";
import { cellText } from "@/domain/import/values";
import { CURRENCIES, type Currency } from "@/domain/organizations/schema";
import { countryLabel, customerClassLabel, organizationStatusLabel, toOptions } from "@/i18n/da";
import { formatNumber } from "@/lib/format";
import { checkDuplicates, finishImport, importChunk, startImport, type DuplicateCandidate } from "@/app/(app)/import/actions";

type Step = "upload" | "setup" | "preview" | "running" | "done";
type Decision = "create" | "skip";

type PreviewRow = BuiltRow & {
  inFile: { first: number; by: "registration" | "name" } | null;
  matches: DuplicateCandidate[];
  decision: Decision;
};

const CHUNK = 200;

/** Guess the currency from the sheet name ("Benelux" → EUR, "Sverige" → SEK). */
function guessCurrency(name: string): Currency {
  const n = name.toLowerCase();
  if (/(benelux|holland|nederland|belg|lux|tysk|german|deutsch|frank|europa|euro)/.test(n)) return "EUR";
  if (/(sverige|sweden|svensk)/.test(n)) return "SEK";
  if (/(norge|norway|norsk)/.test(n)) return "NOK";
  if (/(uk|england|britain|storbritannien)/.test(n)) return "GBP";
  return "DKK";
}

function guessCountry(name: string): string {
  const n = name.toLowerCase();
  if (/(benelux|holland|nederland)/.test(n)) return "NL";
  if (/belg/.test(n)) return "BE";
  if (/lux/.test(n)) return "LU";
  if (/(sverige|sweden)/.test(n)) return "SE";
  if (/(norge|norway)/.test(n)) return "NO";
  if (/(tysk|german|deutsch)/.test(n)) return "DE";
  return "DK";
}

function rowStatus(r: PreviewRow): "error" | "duplicate" | "possible" | "new" {
  if (r.errors.length) return "error";
  if (r.inFile || r.matches.some((m) => m.match !== "similar")) return "duplicate";
  if (r.matches.length) return "possible";
  return "new";
}

/** CSV for Excel: semicolon-separated with BOM so æøå display correctly. */
function downloadCsv(fileName: string, rows: string[][]) {
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ImportWizard({ users, currentUserId }: { users: User[]; currentUserId: string }) {
  const [step, setStep] = useState<Step>("upload");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [settings, setSettings] = useState<(SheetSettings & { include: boolean })[]>([]);
  const [mapping, setMapping] = useState<Record<string, TargetField>>({});
  const [options, setOptions] = useState<ImportOptions>({
    status: "prospect",
    lastContactType: "physical_visit",
    defaultClass: "C",
    defaultAccountManagerId: currentUserId,
  });
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [filter, setFilter] = useState<"all" | "notes" | "duplicate" | "error">("all");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const included = settings.filter((s) => s.include);
  /** Column headers across the selected sheets (they normally share one layout). */
  const headers = useMemo(() => {
    const seen = new Map<string, { header: string; examples: string[] }>();
    for (const s of sheets) {
      if (!settings.find((x) => x.name === s.name)?.include) continue;
      s.headers.forEach((h, i) => {
        const key = normalizeHeader(h);
        if (!key) return;
        const entry = seen.get(key) ?? { header: h, examples: [] };
        for (const r of s.rows) {
          if (entry.examples.length >= 3) break;
          const t = cellText(r.cells[i]);
          if (t && !entry.examples.includes(t)) entry.examples.push(t);
        }
        seen.set(key, entry);
      });
    }
    return [...seen.entries()];
  }, [sheets, settings]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const read = await readWorkbook(file);
      const usable = read.filter((s) => s.headers.length > 0);
      if (usable.length === 0) throw new Error("Filen indeholder ingen faneblade med kolonneoverskrifter.");
      setFileName(file.name);
      setSheets(usable);
      setSettings(usable.map((s) => ({
        name: s.name,
        include: s.rows.some((r) => !isEmptyRow(r.cells)),
        market: s.name,
        currency: guessCurrency(s.name),
        defaultCountry: guessCountry(s.name),
      })));
      const allHeaders = [...new Set(usable.flatMap((s) => s.headers))];
      const auto = autoMap(allHeaders);
      setMapping(Object.fromEntries(allHeaders.map((h, i) => [normalizeHeader(h), auto[i]])));
      setStep("setup");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Filen kunne ikke læses.");
    } finally {
      setBusy(false);
    }
  }

  const mappedTargets = Object.values(mapping);
  const doubleMapped = mappedTargets.filter((t, i) => t !== "ignore" && mappedTargets.indexOf(t) !== i);

  async function buildPreview() {
    setError(null);
    if (!mappedTargets.includes("name")) {
      setError('Vælg hvilken kolonne der indeholder kundenavnet ("Kundenavn").');
      return;
    }
    if (doubleMapped.length) {
      setError(`Feltet "${targetFields[doubleMapped[0] as Exclude<TargetField, "ignore">].label}" er valgt for flere kolonner.`);
      return;
    }
    if (included.length === 0) {
      setError("Vælg mindst ét faneblad.");
      return;
    }
    setBusy(true);
    try {
      const built: BuiltRow[] = [];
      let index = 0;
      for (const s of included) {
        const sheet = sheets.find((x) => x.name === s.name)!;
        const sheetMapping = sheet.headers.map((h) => mapping[normalizeHeader(h)] ?? "ignore");
        for (const r of sheet.rows) {
          if (isEmptyRow(r.cells)) continue;
          built.push(buildRow(r.cells, sheetMapping, s, options, users, { index: index++, excelRow: r.excelRow }));
        }
      }
      if (built.length === 0) throw new Error("De valgte faneblade har ingen rækker med data.");

      const keys = built
        .filter((r) => r.values)
        .map((r) => ({ index: r.index, name: r.values!.name, country: r.values!.country, registration_number: r.values!.registration_number }));
      const inFile = findInFileDuplicates(keys);

      const candidates: DuplicateCandidate[] = [];
      for (let i = 0; i < keys.length; i += 250) {
        const res = await checkDuplicates(keys.slice(i, i + 250).map((k) => ({ i: k.index, name: k.name, country: k.country, registration_number: k.registration_number })));
        if (!res.ok) throw new Error(res.message);
        candidates.push(...res.candidates);
      }

      setPreview(built.map((r) => {
        const matches = candidates.filter((c) => c.row_index === r.index);
        const row: PreviewRow = { ...r, inFile: inFile.get(r.index) ?? null, matches, decision: "create" };
        row.decision = rowStatus(row) === "duplicate" ? "skip" : "create";
        return row;
      }));
      setFilter("all");
      setStep("preview");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Forhåndsvisningen kunne ikke laves.");
    } finally {
      setBusy(false);
    }
  }

  const counts = useMemo(() => {
    const c = { total: preview.length, create: 0, skip: 0, error: 0, duplicate: 0, possible: 0, notes: 0 };
    for (const r of preview) {
      const s = rowStatus(r);
      if (s === "error") c.error++;
      else if (r.decision === "create") c.create++;
      else c.skip++;
      if (s === "duplicate") c.duplicate++;
      if (s === "possible") c.possible++;
      if (r.warnings.length) c.notes++;
    }
    return c;
  }, [preview]);

  const visible = preview.filter((r) => {
    const s = rowStatus(r);
    if (filter === "error") return s === "error";
    if (filter === "duplicate") return s === "duplicate" || s === "possible";
    if (filter === "notes") return r.warnings.length > 0;
    return true;
  });

  function setDecision(index: number, decision: Decision) {
    setPreview((rows) => rows.map((r) => (r.index === index ? { ...r, decision } : r)));
  }

  function reportRows(): { sheet: string; row: number; name: string; reason: string }[] {
    const out: { sheet: string; row: number; name: string; reason: string }[] = [];
    for (const r of preview) {
      const name = r.values?.name ?? "";
      if (r.errors.length) out.push({ sheet: r.sheet, row: r.excelRow, name, reason: `Fejl: ${r.errors.join("; ")}` });
      else if (r.decision === "skip") out.push({ sheet: r.sheet, row: r.excelRow, name, reason: `Sprunget over: ${duplicateText(r)}` });
      if (r.warnings.length) out.push({ sheet: r.sheet, row: r.excelRow, name, reason: `Bemærkning: ${r.warnings.join("; ")}` });
    }
    return out;
  }

  function duplicateText(r: PreviewRow): string {
    if (r.inFile) {
      const first = preview.find((x) => x.index === r.inFile!.first);
      return `samme ${r.inFile.by === "registration" ? "CVR/reg.nr." : "navn"} som række ${first?.excelRow ?? "?"} i ${first?.sheet ?? "filen"}`;
    }
    const m = r.matches[0];
    if (!m) return "valgt af brugeren";
    return `${m.match === "registration" ? "samme CVR/reg.nr. som" : m.match === "name" ? "samme navn som" : "ligner"} "${m.organization_name}"`;
  }

  async function runImport() {
    setError(null);
    const toCreate = preview.filter((r) => rowStatus(r) !== "error" && r.decision === "create" && r.values);
    setStep("running");
    setProgress({ done: 0, total: toCreate.length });
    const start = await startImport({ fileName, sheetNames: included.map((s) => s.name), options: { ...options, sheets: included } });
    if (!start.ok) {
      setError(start.message);
      setStep("preview");
      return;
    }
    let created = 0;
    for (let i = 0; i < toCreate.length; i += CHUNK) {
      const res = await importChunk(start.batchId, toCreate.slice(i, i + CHUNK).map((r) => r.values));
      if (!res.ok) {
        setError(`${res.message} ${created} kunder blev importeret, før fejlen opstod. De kan rulles tilbage under "Tidligere importer".`);
        await finishImport(start.batchId, preview.length - created, reportRows());
        setResult({ created, skipped: preview.length - created });
        setStep("done");
        return;
      }
      created += res.created;
      setProgress({ done: created, total: toCreate.length });
    }
    await finishImport(start.batchId, preview.length - created, reportRows());
    setResult({ created, skipped: preview.length - created });
    setStep("done");
    router.refresh(); // update "Tidligere importer"
  }

  function reset() {
    setStep("upload");
    setSheets([]);
    setSettings([]);
    setMapping({});
    setPreview([]);
    setResult(null);
    setError(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  const targetOptions = [
    { value: "ignore", label: "— Importeres ikke —" },
    ...Object.entries(targetFields).map(([value, def]) => ({ value, label: def.label })),
  ];
  const stepNames: [Step, string][] = [["upload", "Vælg fil"], ["setup", "Kolonner og valg"], ["preview", "Kontrollér"], ["done", "Færdig"]];
  const stepIndex = step === "running" ? 2 : stepNames.findIndex(([s]) => s === step);

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap gap-2" aria-label="Trin">
        {stepNames.map(([s, label], i) => (
          <li key={s} aria-current={i === stepIndex ? "step" : undefined}
            className={cn("rounded-full px-3 py-1 text-sm font-semibold", i === stepIndex ? "bg-navy text-on-navy" : i < stepIndex ? "bg-ok-bg text-ok" : "bg-white text-ink-muted border border-line")}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {error && <Notice kind="error">{error}</Notice>}

      {step === "upload" && (
        <Card>
          <SectionTitle>Vælg Excel- eller CSV-fil</SectionTitle>
          <label
            htmlFor="import-file"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); void onFile(e.dataTransfer.files[0]); }}
            className="flex cursor-pointer flex-col items-center gap-3 rounded-card border-2 border-dashed border-line bg-cream/50 p-10 text-center hover:border-navy"
          >
            <FileSpreadsheet size={40} aria-hidden className="text-navy" />
            <span className="text-lg font-semibold text-navy">{busy ? "Læser filen …" : "Træk filen hertil, eller klik for at vælge"}</span>
            <span className="text-ink-muted">.xlsx eller .csv, højst 10 MB. Filen læses på din computer og sendes først, når du trykker Importér.</span>
            <input ref={fileInput} id="import-file" type="file" accept=".xlsx,.csv,text/csv" className="sr-only" disabled={busy}
              onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
        </Card>
      )}

      {step === "setup" && (
        <>
          <Card>
            <SectionTitle>Faneblade i {fileName}</SectionTitle>
            <p className="mb-4 text-ink-muted">Vælg hvilke faneblade der skal importeres. Marked, valuta og land bruges for alle rækker i fanebladet, hvis rækken ikke selv angiver dem.</p>
            <div className="flex flex-col gap-4">
              {settings.map((s, i) => {
                const rowCount = sheets[i].rows.filter((r) => !isEmptyRow(r.cells)).length;
                const update = (patch: Partial<typeof s>) => setSettings((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <div key={s.name} className="grid grid-cols-1 items-end gap-3 rounded-control border border-line p-4 md:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]">
                    <Checkbox id={`sheet-${i}`} label={`${s.name} (${formatNumber(rowCount)} rækker)`} checked={s.include} disabled={rowCount === 0}
                      onChange={(e) => update({ include: e.target.checked })} />
                    <Field id={`market-${i}`} label="Marked">
                      <Input id={`market-${i}`} value={s.market} onChange={(e) => update({ market: e.target.value })} disabled={!s.include} />
                    </Field>
                    <Field id={`currency-${i}`} label="Valuta for beløb">
                      <Select id={`currency-${i}`} value={s.currency} onChange={(e) => update({ currency: e.target.value as Currency })} disabled={!s.include}
                        options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
                    </Field>
                    <Field id={`country-${i}`} label="Land hvis tomt">
                      <Select id={`country-${i}`} value={s.defaultCountry} onChange={(e) => update({ defaultCountry: e.target.value })} disabled={!s.include}
                        options={toOptions(countryLabel)} />
                    </Field>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <SectionTitle>Kolonner</SectionTitle>
            <p className="mb-4 text-ink-muted">Kolonnerne er koblet automatisk ud fra overskrifterne. Ret koblingen, hvis noget er forkert.</p>
            <Table caption="Kobling af kolonner" className="max-h-none">
              <thead><tr><Th>Kolonne i filen</Th><Th>Eksempler</Th><Th>Bliver til</Th></tr></thead>
              <tbody>
                {headers.map(([key, { header, examples }]) => (
                  <Tr key={key}>
                    <Td className="font-semibold">{header}</Td>
                    <Td className="max-w-xs text-sm text-ink-muted"><span className="line-clamp-2 break-words">{examples.join(" · ") || "(tom)"}</span></Td>
                    <Td className="min-w-64">
                      <label htmlFor={`map-${key}`} className="sr-only">Felt for kolonnen {header}</label>
                      <Select id={`map-${key}`} value={mapping[key] ?? "ignore"} options={targetOptions}
                        error={mapping[key] !== "ignore" && doubleMapped.includes(mapping[key]) ? "Bruges også af en anden kolonne" : undefined}
                        onChange={(e) => setMapping((m) => ({ ...m, [key]: e.target.value as TargetField }))} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card>
            <SectionTitle>Valg for importen</SectionTitle>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field id="opt-status" label="Status for kunder uden status i filen">
                <Select id="opt-status" value={options.status} options={toOptions(organizationStatusLabel)}
                  onChange={(e) => setOptions({ ...options, status: e.target.value as ImportOptions["status"] })} />
              </Field>
              <Field id="opt-class" label="Kundeklasse når feltet er tomt">
                <Select id="opt-class" value={options.defaultClass}
                  options={toOptions(customerClassLabel).map((o) => ({ ...o, label: `Klasse ${o.label}` }))}
                  onChange={(e) => setOptions({ ...options, defaultClass: e.target.value as ImportOptions["defaultClass"] })} />
              </Field>
              <Field id="opt-manager" label="Kundeansvarlig når sælgeren mangler eller er ukendt">
                <Select id="opt-manager" value={options.defaultAccountManagerId} options={users.map((u) => ({ value: u.id, label: u.full_name }))}
                  onChange={(e) => setOptions({ ...options, defaultAccountManagerId: e.target.value })} />
              </Field>
              <Field id="opt-contact" label="Datoen for seneste besøg/kontakt tæller som"
                hint="Kun et fysisk besøg nulstiller besøgsuret. Vælg 'Anden kontakt', hvis datoen også kan være et opkald eller en mail.">
                <Select id="opt-contact" value={options.lastContactType}
                  hint="Kun et fysisk besøg nulstiller besøgsuret. Vælg 'Anden kontakt', hvis datoen også kan være et opkald eller en mail."
                  options={[{ value: "physical_visit", label: "Fysisk besøg" }, { value: "other", label: "Anden kontakt" }]}
                  onChange={(e) => setOptions({ ...options, lastContactType: e.target.value as ImportOptions["lastContactType"] })} />
              </Field>
            </div>
          </Card>

          <div className="flex flex-wrap gap-3">
            <Button size="lg" onClick={buildPreview} disabled={busy}>{busy ? "Kontrollerer …" : "Kontrollér rækkerne"}</Button>
            <Button size="lg" variant="ghost" onClick={reset}>Vælg en anden fil</Button>
          </div>
        </>
      )}

      {step === "preview" && (
        <>
          <dl className="grid grid-cols-2 rounded-card border border-line bg-white sm:grid-cols-4">
            {[
              ["Importeres", counts.create, "ok"],
              ["Springes over", counts.skip, "neutral"],
              ["Fejl", counts.error, counts.error ? "overdue" : "neutral"],
              ["Med bemærkninger", counts.notes, counts.notes ? "soon" : "neutral"],
            ].map(([label, value, tone], i) => (
              <div key={String(label)} className={cn("flex flex-col gap-1 p-5", i < 3 && "sm:border-r", "border-dashed border-line")}>
                <dt className="text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">{label}</dt>
                <dd className={cn("tabular text-3xl font-bold", tone === "ok" ? "text-ok" : tone === "overdue" ? "text-overdue" : tone === "soon" ? "text-soon" : "text-navy")}>{formatNumber(value as number)}</dd>
              </div>
            ))}
          </dl>

          {counts.duplicate + counts.possible > 0 && (
            <Notice kind="info">
              {counts.duplicate} rækker findes allerede og springes over som standard. {counts.possible > 0 && `${counts.possible} ligner eksisterende kunder og importeres som standard. `}
              Du kan ændre valget for hver række.
            </Notice>
          )}

          <div role="tablist" aria-label="Filtrér rækker" className="flex flex-wrap gap-2">
            {([["all", `Alle (${counts.total})`], ["notes", `Med bemærkninger (${counts.notes})`], ["duplicate", `Dubletter (${counts.duplicate + counts.possible})`], ["error", `Fejl (${counts.error})`]] as const).map(([key, label]) => (
              <button key={key} role="tab" type="button" aria-selected={filter === key} onClick={() => setFilter(key)}
                className={buttonClasses(filter === key ? "primary" : "secondary")}>{label}</button>
            ))}
          </div>

          <Table caption="Forhåndsvisning af importen">
            <thead><tr><Th>Række</Th><Th>Kunde</Th><Th>Land</Th><Th>Klasse</Th><Th>Resultat</Th><Th>Bemærkninger</Th></tr></thead>
            <tbody>
              {visible.slice(0, 500).map((r) => {
                const s = rowStatus(r);
                return (
                  <Tr key={r.index}>
                    <Td className="text-sm whitespace-nowrap text-ink-muted">{r.sheet} · {r.excelRow}</Td>
                    <Td className="font-semibold">{r.values?.name ?? <span className="text-ink-muted">(intet navn)</span>}</Td>
                    <Td>{r.values?.country}</Td>
                    <Td>{r.values?.customer_class}</Td>
                    <Td className="min-w-48">
                      {s === "error" ? (
                        <Badge tone="overdue" icon={<AlertTriangle size={15} aria-hidden />}>Fejl</Badge>
                      ) : s === "new" ? (
                        <Badge tone="ok" icon={<CheckCircle2 size={15} aria-hidden />}>Ny kunde</Badge>
                      ) : (
                        <div className="flex flex-col items-start gap-2">
                          <Badge tone={s === "duplicate" ? "neutral" : "soon"} icon={<Copy size={15} aria-hidden />}>
                            {s === "duplicate" ? "Dublet" : "Mulig dublet"}
                          </Badge>
                          <label htmlFor={`dec-${r.index}`} className="sr-only">Hvad skal der ske med {r.values?.name}</label>
                          <Select id={`dec-${r.index}`} value={r.decision} className="min-h-10 py-1 text-sm"
                            options={[{ value: "skip", label: "Spring over" }, { value: "create", label: "Opret alligevel" }]}
                            onChange={(e) => setDecision(r.index, e.target.value as Decision)} />
                        </div>
                      )}
                    </Td>
                    <Td className="max-w-md text-sm">
                      {r.errors.map((t) => <p key={t} className="font-semibold text-overdue">{t}</p>)}
                      {s === "duplicate" || s === "possible" ? (
                        <p>
                          {r.inFile ? duplicateText(r) : r.matches.map((m, i) => (
                            <span key={m.organization_id}>
                              {i > 0 && ", "}
                              {m.match === "registration" ? "Samme CVR/reg.nr. som " : m.match === "name" ? "Samme navn som " : "Ligner "}
                              <Link href={`/kunder/${m.organization_id}`} target="_blank" className="text-navy underline">{m.organization_name}</Link>
                            </span>
                          ))}
                        </p>
                      ) : null}
                      {r.warnings.map((t) => <p key={t} className="text-soon">{t}</p>)}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
          {visible.length > 500 && <p className="text-ink-muted">Viser de første 500 af {formatNumber(visible.length)} rækker. Alle rækker importeres.</p>}

          <div className="sticky bottom-16 z-10 flex flex-wrap gap-3 rounded-card border border-line bg-white p-4 lg:bottom-0">
            <Button size="lg" onClick={runImport} disabled={counts.create === 0} icon={<Upload size={18} aria-hidden />}>
              Importér {formatNumber(counts.create)} {counts.create === 1 ? "kunde" : "kunder"}
            </Button>
            <Button size="lg" variant="secondary" onClick={() => setStep("setup")}>Tilbage til kolonner</Button>
            <Button size="lg" variant="ghost" icon={<Download size={18} aria-hidden />}
              onClick={() => downloadCsv("import-kontrol.csv", [["Faneblad", "Række", "Kunde", "Bemærkning"], ...reportRows().map((r) => [r.sheet, String(r.row), r.name, r.reason])])}>
              Hent rapport
            </Button>
          </div>
        </>
      )}

      {step === "running" && (
        <Card>
          <SectionTitle>Importerer …</SectionTitle>
          <div className="h-3 overflow-hidden rounded-full bg-neutral-bg" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}
            aria-label="Fremdrift">
            <div className="h-full bg-navy transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
          <p className="mt-3 tabular text-ink-muted">{formatNumber(progress.done)} af {formatNumber(progress.total)} kunder</p>
        </Card>
      )}

      {step === "done" && result && (
        <Card>
          <SectionTitle>Importen er færdig</SectionTitle>
          <div className="flex flex-col gap-4">
            <Notice kind={result.created > 0 ? "success" : "info"}>
              {formatNumber(result.created)} kunder er importeret. {formatNumber(result.skipped)} rækker er sprunget over eller havde fejl.
            </Notice>
            <div className="flex flex-wrap gap-3">
              <Link href="/kunder" className={buttonClasses("primary")}>Se kunderne</Link>
              <Button variant="secondary" icon={<Download size={18} aria-hidden />}
                onClick={() => downloadCsv("import-rapport.csv", [["Faneblad", "Række", "Kunde", "Bemærkning"], ...reportRows().map((r) => [r.sheet, String(r.row), r.name, r.reason])])}>
                Hent fejlrapport
              </Button>
              <Button variant="ghost" onClick={reset} icon={<CircleSlash size={18} aria-hidden />}>Ny import</Button>
            </div>
            <p className="text-ink-muted">Fortryder du, kan importen rulles tilbage under &quot;Tidligere importer&quot; nedenfor.</p>
          </div>
        </Card>
      )}
    </div>
  );
}
