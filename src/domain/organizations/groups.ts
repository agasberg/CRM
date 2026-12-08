/**
 * Groups of companies (koncerner): order the members as a tree and add up the figures.
 * Amounts are summed per currency and never converted.
 */
type Member = {
  id: string | null;
  name: string | null;
  parent_organization_id: string | null;
  sales_12m_amount: number | null;
  sales_24m_amount: number | null;
  sales_36m_amount: number | null;
  sales_12m_volume_m3: number | null;
  sales_currency: string | null;
  annual_potential_amount: number | null;
  annual_potential_currency: string | null;
  annual_potential_m3: number | null;
  open_opportunity_count: number | null;
};

/** Members in tree order (parent before its subsidiaries, by name) with their level (0 = top). */
export function groupTree<T extends Member>(members: T[], rootId: string): { member: T; level: number }[] {
  const children = new Map<string, T[]>();
  for (const m of members) {
    if (!m.parent_organization_id) continue;
    const list = children.get(m.parent_organization_id) ?? [];
    list.push(m);
    children.set(m.parent_organization_id, list);
  }
  const out: { member: T; level: number }[] = [];
  const seen = new Set<string>();
  const walk = (m: T, level: number) => {
    if (!m.id || seen.has(m.id)) return;
    seen.add(m.id);
    out.push({ member: m, level });
    for (const c of (children.get(m.id) ?? []).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "da"))) walk(c, level + 1);
  };
  const root = members.find((m) => m.id === rootId);
  if (root) walk(root, 0);
  // Anything not reached (e.g. a parent the user cannot see) is listed last.
  for (const m of members) if (m.id && !seen.has(m.id)) walk(m, 1);
  return out;
}

export function groupTotals(members: Member[]) {
  const per = (pick: (m: Member) => [string | null, number | null]) => {
    const map = new Map<string, number>();
    for (const m of members) {
      const [cur, n] = pick(m);
      if (n === null || n === undefined) continue;
      map.set(cur || "DKK", (map.get(cur || "DKK") ?? 0) + Number(n));
    }
    return [...map.entries()].map(([currency, amount]) => ({ currency, amount }));
  };
  const sum = (pick: (m: Member) => number | null) =>
    members.some((m) => pick(m) !== null) ? members.reduce((s, m) => s + Number(pick(m) ?? 0), 0) : null;
  return {
    count: members.length,
    sales12: per((m) => [m.sales_currency, m.sales_12m_amount]),
    sales24: per((m) => [m.sales_currency, m.sales_24m_amount]),
    sales36: per((m) => [m.sales_currency, m.sales_36m_amount]),
    potential: per((m) => [m.annual_potential_currency, m.annual_potential_amount]),
    m3: sum((m) => m.sales_12m_volume_m3),
    potentialM3: sum((m) => m.annual_potential_m3),
    openOpportunities: members.reduce((s, m) => s + (m.open_opportunity_count ?? 0), 0),
  };
}
