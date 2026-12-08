import { Badge } from "@/components/ui/Badge";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import type { Database } from "@/lib/supabase/database.types";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";

type Run = Database["public"]["Tables"]["erp_sync_runs"]["Row"];
type Unmatched = { number: string; name: string; sales_12m_amount: number; currency: string };
type Warning = { customerNumber: string; document: string; message: string };

const statusBadge: Record<Run["status"], { tone: "ok" | "soon" | "overdue" | "neutral"; label: string }> = {
  succeeded: { tone: "ok", label: "Gennemført" },
  partial: { tone: "soon", label: "Delvist" },
  failed: { tone: "overdue", label: "Fejlet" },
  running: { tone: "neutral", label: "Kører" },
};
const modeLabel: Record<string, string> = { live: "Nat / manuel", dry_run: "Prøvekørsel", file: "Fra fil" };

/**
 * Indstillinger → Business Central: the latest nightly runs, BC customers with
 * sales that are not linked to a CRM customer, and warnings from the last run.
 */
export function BcSyncLog({ runs }: { runs: Run[] }) {
  const last = runs[0];
  const unmatched = (last?.unmatched ?? []) as Unmatched[];
  const warnings = (last?.warnings ?? []) as Warning[];
  return (
    <section aria-labelledby="bc-heading" className="mt-10 flex max-w-5xl flex-col gap-6">
      <h2 id="bc-heading" className="text-2xl font-semibold text-navy">Business Central</h2>
      <p className="max-w-3xl text-ink-muted">
        Hver nat hentes salg (12, 24 og 36 måneder) og købte m³ (12 måneder) fra Business Central for alle kunder
        med et BC-kundenummer. En kunde uden BC-kundenummer kobles automatisk, hvis dens kundenummer i CRM
        svarer til et kundenummer i Business Central. Opsætningen er beskrevet i docs/business-central.md.
      </p>

      {!last ? (
        <Card>
          <p>Synkroniseringen har ikke kørt endnu.</p>
        </Card>
      ) : (
        <>
          <Card>
            <SectionTitle>Seneste kørsler</SectionTitle>
            <Table caption="Seneste kørsler med Business Central">
              <thead>
                <tr>
                  <Th>Startet</Th>
                  <Th>Status</Th>
                  <Th className="hidden sm:table-cell">Type</Th>
                  <Th className="text-right">Koblet</Th>
                  <Th className="text-right">Opdateret</Th>
                  <Th className="hidden text-right md:table-cell">Bilag læst</Th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <Tr key={r.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(r.started_at)}</Td>
                    <Td>
                      <Badge tone={statusBadge[r.status].tone}>{statusBadge[r.status].label}</Badge>
                      {r.error && <div className="mt-1 max-w-md text-sm text-overdue">{r.error}</div>}
                    </Td>
                    <Td className="hidden sm:table-cell">{modeLabel[r.mode] ?? r.mode}</Td>
                    <Td className="text-right tabular">{formatNumber(r.customers_matched)}</Td>
                    <Td className="text-right tabular">{formatNumber(r.customers_updated)}</Td>
                    <Td className="hidden text-right tabular md:table-cell">{formatNumber(r.documents_read)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {last.period_end && <p className="mt-3 text-sm text-ink-muted">Seneste tal gælder til og med {formatDate(last.period_end)}.</p>}
          </Card>

          <Card>
            <SectionTitle>Kunder i Business Central uden kobling ({unmatched.length})</SectionTitle>
            {unmatched.length === 0 ? (
              <p className="text-ink-muted">Alle kunder med salg i Business Central er koblet til en kunde i CRM.</p>
            ) : (
              <>
                <p className="mb-3 text-ink-muted">
                  Disse kunder har købt noget de sidste 36 måneder, men findes ikke i CRM med samme nummer.
                  Skriv BC-kundenummeret på den rigtige kunde (Rediger → BC-kundenummer), så kommer tallene med i nat.
                </p>
                <Table caption="Kunder i Business Central uden kobling">
                  <thead>
                    <tr><Th>BC-nr.</Th><Th>Navn i Business Central</Th><Th className="text-right">Salg 12 mdr.</Th></tr>
                  </thead>
                  <tbody>
                    {unmatched.map((u) => (
                      <Tr key={u.number}>
                        <Td className="tabular">{u.number}</Td>
                        <Td>{u.name}</Td>
                        <Td className="text-right whitespace-nowrap tabular">{formatMoney(u.sales_12m_amount, u.currency)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </>
            )}
          </Card>

          {warnings.length > 0 && (
            <Card>
              <SectionTitle>Advarsler fra seneste kørsel ({warnings.length})</SectionTitle>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {warnings.map((w, i) => (
                  <li key={i}>
                    {w.customerNumber && <span className="font-semibold">Kunde {w.customerNumber}</span>}
                    {w.document && <> · bilag {w.document}</>}: {w.message}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </section>
  );
}
