import { Badge } from "@/components/ui/Badge";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import type { Database } from "@/lib/supabase/database.types";
import { getFormat, getMessages } from "@/i18n/server";

type Run = Database["public"]["Tables"]["erp_sync_runs"]["Row"];
type Unmatched = { number: string; name: string; sales_12m_amount: number; currency: string };
type Warning = { customerNumber: string; document: string; message: string };

const statusTone: Record<Run["status"], "ok" | "soon" | "overdue" | "neutral"> = {
  succeeded: "ok",
  partial: "soon",
  failed: "overdue",
  running: "neutral",
};

/**
 * Indstillinger → Business Central: the latest nightly runs, BC customers with
 * sales that are not linked to a CRM customer, and warnings from the last run.
 */
export async function BcSyncLog({ runs }: { runs: Run[] }) {
  const [m, f] = await Promise.all([getMessages(), getFormat()]);
  const t = m.settings.bc;
  const last = runs[0];
  const unmatched = (last?.unmatched ?? []) as Unmatched[];
  const warnings = (last?.warnings ?? []) as Warning[];
  return (
    <section aria-labelledby="bc-heading" className="mt-10 flex max-w-5xl flex-col gap-6">
      <h2 id="bc-heading" className="text-2xl font-semibold text-navy">Business Central</h2>
      <p className="max-w-3xl text-ink-muted">{t.intro}</p>

      {!last ? (
        <Card>
          <p>{t.neverRun}</p>
        </Card>
      ) : (
        <>
          <Card>
            <SectionTitle>{t.runs}</SectionTitle>
            <Table caption={t.runsCaption}>
              <thead>
                <tr>
                  <Th>{t.started}</Th>
                  <Th>{t.status}</Th>
                  <Th className="hidden sm:table-cell">{t.type}</Th>
                  <Th className="text-right">{t.matched}</Th>
                  <Th className="text-right">{t.updated}</Th>
                  <Th className="hidden text-right md:table-cell">{t.documents}</Th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <Tr key={r.id}>
                    <Td className="whitespace-nowrap">{f.dateTime(r.started_at)}</Td>
                    <Td>
                      <Badge tone={statusTone[r.status]}>{t.statusLabel[r.status]}</Badge>
                      {r.error && <div className="mt-1 max-w-md text-sm text-overdue">{r.error}</div>}
                    </Td>
                    <Td className="hidden sm:table-cell">{t.modeLabel[r.mode] ?? r.mode}</Td>
                    <Td className="text-right tabular">{f.number(r.customers_matched)}</Td>
                    <Td className="text-right tabular">{f.number(r.customers_updated)}</Td>
                    <Td className="hidden text-right tabular md:table-cell">{f.number(r.documents_read)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {last.period_end && <p className="mt-3 text-sm text-ink-muted">{t.periodEnd(f.date(last.period_end))}</p>}
          </Card>

          <Card>
            <SectionTitle>{t.unmatched(unmatched.length)}</SectionTitle>
            {unmatched.length === 0 ? (
              <p className="text-ink-muted">{t.allMatched}</p>
            ) : (
              <>
                <p className="mb-3 text-ink-muted">{t.unmatchedNote}</p>
                <Table caption={t.unmatchedCaption}>
                  <thead>
                    <tr><Th>{t.number}</Th><Th>{t.nameInBc}</Th><Th className="text-right">{t.sales12}</Th></tr>
                  </thead>
                  <tbody>
                    {unmatched.map((u) => (
                      <Tr key={u.number}>
                        <Td className="tabular">{u.number}</Td>
                        <Td>{u.name}</Td>
                        <Td className="text-right whitespace-nowrap tabular">{f.money(u.sales_12m_amount, u.currency)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </>
            )}
          </Card>

          {warnings.length > 0 && (
            <Card>
              <SectionTitle>{t.warnings(warnings.length)}</SectionTitle>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {warnings.map((w, i) => (
                  <li key={i}>
                    {w.customerNumber && <span className="font-semibold">{t.customer(w.customerNumber)}</span>}
                    {w.document && t.document(w.document)}: {w.message}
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
