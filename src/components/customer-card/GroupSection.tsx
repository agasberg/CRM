import Link from "next/link";
import { Building2, CornerDownRight } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { ClassBadge, VisitStateBadge } from "@/components/ui/Badge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { groupTotals, groupTree } from "@/domain/organizations/groups";
import type { GroupMember } from "@/lib/data/organizations";
import type { VisitState } from "@/i18n/da/labels";
import { getFormat, getMessages } from "@/i18n/server";

/** "Koncern" tab on the customer card: the whole group with totals. */
export async function GroupSection({ members, rootId, currentId }: { members: GroupMember[]; rootId: string; currentId: string }) {
  const [m, f] = await Promise.all([getMessages(), getFormat()]);
  const g = m.card.group;
  const { money: formatMoney, number: formatNumber } = f;
  const totalText = (list: { currency: string; amount: number }[]) => (list.length ? f.moneyTotals(list) : "–");
  const tree = groupTree(members, rootId);
  const t = groupTotals(members);
  const tiles: [string, string][] = [
    [g.companies, String(t.count)],
    [g.sales12, totalText(t.sales12)],
    [g.sales24, totalText(t.sales24)],
    [g.sales36, totalText(t.sales36)],
    [g.boughtM3, t.m3 === null ? "–" : `${formatNumber(t.m3)} m³`],
    [g.potential, totalText(t.potential)],
    [g.potentialM3, t.potentialM3 === null ? "–" : `${formatNumber(t.potentialM3)} m³`],
    [g.openOpportunities, String(t.openOpportunities)],
  ];
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <SectionTitle>{g.total}</SectionTitle>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {tiles.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{label}</dt>
              <dd className="text-lg font-semibold tabular text-navy">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-ink-muted">{g.totalNote}</p>
      </Card>

      <Card>
        <SectionTitle>{g.members}</SectionTitle>
        <Table caption={g.members}>
          <thead>
            <tr>
              <Th>{g.company}</Th>
              <Th>{g.customerClass}</Th>
              <Th className="hidden md:table-cell">{g.manager}</Th>
              <Th>{g.visits}</Th>
              <Th className="text-right">{g.sales12}</Th>
              <Th className="hidden text-right lg:table-cell">{g.boughtM3Short}</Th>
            </tr>
          </thead>
          <tbody>
            {tree.map(({ member: c, level }) => {
              const current = c.id === currentId;
              return (
                <Tr key={c.id} className={current ? "bg-navy-tint" : undefined}>
                  <Td>
                    <span className="flex items-start gap-1.5" style={{ paddingLeft: `${Math.min(level, 4) * 1.25}rem` }}>
                      {level === 0 ? <Building2 size={16} aria-hidden className="mt-1 shrink-0 text-ink-muted" />
                        : <CornerDownRight size={16} aria-hidden className="mt-1 shrink-0 text-ink-muted" />}
                      <span>
                        {current ? <strong className="text-navy">{c.name}</strong>
                          : <Link href={`/kunder/${c.id}`} className="font-semibold text-navy underline">{c.name}</Link>}
                        <span className="block text-sm text-ink-muted">
                          {[level === 0 ? g.parent : "", current ? g.thisCustomer : "", c.city ?? ""].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </span>
                  </Td>
                  <Td>{c.customer_class && <ClassBadge value={c.customer_class} />}</Td>
                  <Td className="hidden md:table-cell">{c.account_manager_name}</Td>
                  <Td>{c.visit_state && c.visit_state !== "none" && <VisitStateBadge state={c.visit_state as VisitState} />}</Td>
                  <Td className="text-right whitespace-nowrap">{formatMoney(c.sales_12m_amount, c.sales_currency ?? "DKK") || "–"}</Td>
                  <Td className="hidden text-right whitespace-nowrap lg:table-cell">
                    {c.sales_12m_volume_m3 !== null ? `${formatNumber(c.sales_12m_volume_m3)} m³` : "–"}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
        <p className="mt-3 text-sm text-ink-muted">{g.moveNote}</p>
      </Card>
    </div>
  );
}
