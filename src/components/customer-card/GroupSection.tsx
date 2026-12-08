import Link from "next/link";
import { Building2, CornerDownRight } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { ClassBadge, VisitStateBadge } from "@/components/ui/Badge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { groupTotals, groupTree } from "@/domain/organizations/groups";
import type { GroupMember } from "@/lib/data/organizations";
import type { VisitState } from "@/i18n/da";
import { formatMoney, formatMoneyTotals, formatNumber } from "@/lib/format";

const totalText = (list: { currency: string; amount: number }[]) => (list.length ? formatMoneyTotals(list) : "–");

/** "Koncern" tab on the customer card: the whole group with totals. */
export function GroupSection({ members, rootId, currentId }: { members: GroupMember[]; rootId: string; currentId: string }) {
  const tree = groupTree(members, rootId);
  const t = groupTotals(members);
  const tiles: [string, string][] = [
    ["Selskaber", String(t.count)],
    ["Salg 12 mdr.", totalText(t.sales12)],
    ["Salg 24 mdr.", totalText(t.sales24)],
    ["Salg 36 mdr.", totalText(t.sales36)],
    ["Købt m³, 12 mdr.", t.m3 === null ? "–" : `${formatNumber(t.m3)} m³`],
    ["Årligt potentiale", totalText(t.potential)],
    ["Potentiale m³", t.potentialM3 === null ? "–" : `${formatNumber(t.potentialM3)} m³`],
    ["Åbne salgsmuligheder", String(t.openOpportunities)],
  ];
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <SectionTitle>Koncernen samlet</SectionTitle>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {tiles.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{label}</dt>
              <dd className="text-lg font-semibold tabular text-navy">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-ink-muted">Summen af alle selskaber i koncernen. Beløb i forskellige valutaer lægges ikke sammen.</p>
      </Card>

      <Card>
        <SectionTitle>Selskaber i koncernen</SectionTitle>
        <Table caption="Selskaber i koncernen">
          <thead>
            <tr>
              <Th>Selskab</Th>
              <Th>Klasse</Th>
              <Th className="hidden md:table-cell">Ansvarlig</Th>
              <Th>Besøg</Th>
              <Th className="text-right">Salg 12 mdr.</Th>
              <Th className="hidden text-right lg:table-cell">Købt m³</Th>
            </tr>
          </thead>
          <tbody>
            {tree.map(({ member: m, level }) => {
              const current = m.id === currentId;
              return (
                <Tr key={m.id} className={current ? "bg-navy-tint" : undefined}>
                  <Td>
                    <span className="flex items-start gap-1.5" style={{ paddingLeft: `${Math.min(level, 4) * 1.25}rem` }}>
                      {level === 0 ? <Building2 size={16} aria-hidden className="mt-1 shrink-0 text-ink-muted" />
                        : <CornerDownRight size={16} aria-hidden className="mt-1 shrink-0 text-ink-muted" />}
                      <span>
                        {current ? <strong className="text-navy">{m.name}</strong>
                          : <Link href={`/kunder/${m.id}`} className="font-semibold text-navy underline">{m.name}</Link>}
                        <span className="block text-sm text-ink-muted">
                          {[level === 0 ? "Moderselskab" : "", current ? "denne kunde" : "", m.city ?? ""].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </span>
                  </Td>
                  <Td>{m.customer_class && <ClassBadge value={m.customer_class} />}</Td>
                  <Td className="hidden md:table-cell">{m.account_manager_name}</Td>
                  <Td>{m.visit_state && m.visit_state !== "none" && <VisitStateBadge state={m.visit_state as VisitState} />}</Td>
                  <Td className="text-right whitespace-nowrap">{formatMoney(m.sales_12m_amount, m.sales_currency ?? "DKK") || "–"}</Td>
                  <Td className="hidden text-right whitespace-nowrap lg:table-cell">
                    {m.sales_12m_volume_m3 !== null ? `${formatNumber(m.sales_12m_volume_m3)} m³` : "–"}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
        <p className="mt-3 text-sm text-ink-muted">Et selskab flyttes til eller fra koncernen under Rediger → Moderselskab.</p>
      </Card>
    </div>
  );
}
