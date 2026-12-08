/**
 * Business Central → CRM: the rules, kept free of network and database code so
 * they can be tested on their own. The sync script (scripts/bc-sync.mts) fetches
 * the data and writes the result.
 *
 *  Sales      = posted sales invoices minus posted sales credit memos, excluding VAT,
 *               in the customer's currency, for rolling 12, 24 and 36 months.
 *  m³         = quantity on item lines whose unit of measure is one of the m³ units
 *               (default "M3"), last 12 months. Credit memos count negative.
 *  Matching   = a CRM customer's "BC-kundenummer" first. If it is empty, the
 *               "Internt kundenummer" when exactly one CRM customer has it.
 *  Currencies are never converted: a document in another currency than the
 *  customer's is left out and reported as a warning.
 */

export type BcCustomer = { number: string; displayName: string; currencyCode: string | null };

export type BcLine = { lineType: string; quantity: number; unitOfMeasureCode: string | null };

export type BcDocument = {
  kind: "invoice" | "credit_memo";
  number: string;
  customerNumber: string;
  date: string; // YYYY-MM-DD (invoiceDate / creditMemoDate)
  currencyCode: string | null; // "" or null = the company's local currency
  amountExcludingTax: number;
  /** Only fetched for the last 12 months (m³). */
  lines?: BcLine[];
};

export type SalesFigures = {
  sales_12m_amount: number;
  sales_24m_amount: number;
  sales_36m_amount: number;
  sales_12m_volume_m3: number;
  sales_currency: string;
};

export type SyncOptions = {
  /** Last day included (normally today). */
  asOf: string;
  /** The BC company's local currency (documents without a currency code). */
  localCurrency: string;
  /** Units of measure that mean m³, e.g. ["M3"]. Compared without case. */
  m3Units: string[];
};

export type Warning = { customerNumber: string; document: string; message: string };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The same calendar day `months` months earlier (end of month clamps: 31.05 → 28/29.02). */
export function monthsBefore(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 - months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** Periods: a document counts in "12 months" when from12 < date <= asOf, and so on. */
export function periods(asOf: string) {
  return { from12: monthsBefore(asOf, 12), from24: monthsBefore(asOf, 24), from36: monthsBefore(asOf, 36) };
}

export function documentCurrency(doc: Pick<BcDocument, "currencyCode">, localCurrency: string): string {
  return (doc.currencyCode || localCurrency).toUpperCase();
}

/** Sales figures per BC customer number. Customers without documents get zeros. */
export function aggregateSales(
  customers: BcCustomer[],
  documents: BcDocument[],
  opts: SyncOptions,
): { figures: Map<string, SalesFigures>; warnings: Warning[] } {
  const { from12, from24, from36 } = periods(opts.asOf);
  const m3 = new Set(opts.m3Units.map((u) => u.trim().toUpperCase()).filter(Boolean));
  const figures = new Map<string, SalesFigures>();
  const warnings: Warning[] = [];

  for (const c of customers) {
    figures.set(c.number, {
      sales_12m_amount: 0, sales_24m_amount: 0, sales_36m_amount: 0, sales_12m_volume_m3: 0,
      sales_currency: documentCurrency(c, opts.localCurrency),
    });
  }

  for (const doc of documents) {
    const f = figures.get(doc.customerNumber);
    if (!f) continue; // customer not in the list (e.g. deleted in BC)
    if (doc.date <= from36 || doc.date > opts.asOf) continue;
    const cur = documentCurrency(doc, opts.localCurrency);
    if (cur !== f.sales_currency) {
      warnings.push({
        customerNumber: doc.customerNumber,
        document: doc.number,
        message: `Bilaget er i ${cur}, kunden i ${f.sales_currency}. Bilaget er ikke talt med.`,
      });
      continue;
    }
    const sign = doc.kind === "credit_memo" ? -1 : 1;
    const amount = sign * doc.amountExcludingTax;
    f.sales_36m_amount += amount;
    if (doc.date > from24) f.sales_24m_amount += amount;
    if (doc.date > from12) {
      f.sales_12m_amount += amount;
      for (const line of doc.lines ?? []) {
        if (line.lineType === "Item" && line.unitOfMeasureCode && m3.has(line.unitOfMeasureCode.toUpperCase())) {
          f.sales_12m_volume_m3 += sign * line.quantity;
        }
      }
    }
  }

  for (const f of figures.values()) {
    f.sales_12m_amount = round2(f.sales_12m_amount);
    f.sales_24m_amount = round2(f.sales_24m_amount);
    f.sales_36m_amount = round2(f.sales_36m_amount);
    f.sales_12m_volume_m3 = round2(f.sales_12m_volume_m3);
  }
  return { figures, warnings };
}

export type CrmCustomer = { id: string; name: string; bc_customer_no: string | null; customer_number: string | null };

export type Match = { organizationId: string; bcNumber: string; via: "bc_customer_no" | "customer_number" };

/** Link BC customers to CRM customers. See the rules at the top of the file. */
export function matchCustomers(bcCustomers: BcCustomer[], crm: CrmCustomer[]) {
  const key = (s: string | null) => (s ?? "").trim().toUpperCase();
  const byBc = new Map<string, CrmCustomer>();
  const byNumber = new Map<string, CrmCustomer[]>();
  for (const c of crm) {
    if (key(c.bc_customer_no)) byBc.set(key(c.bc_customer_no), c);
    else if (key(c.customer_number)) {
      const list = byNumber.get(key(c.customer_number)) ?? [];
      list.push(c);
      byNumber.set(key(c.customer_number), list);
    }
  }
  const matches: Match[] = [];
  const unmatched: BcCustomer[] = [];
  const used = new Set<string>();
  for (const b of bcCustomers) {
    const direct = byBc.get(key(b.number));
    const viaNumber = byNumber.get(key(b.number));
    if (direct && !used.has(direct.id)) {
      matches.push({ organizationId: direct.id, bcNumber: b.number, via: "bc_customer_no" });
      used.add(direct.id);
    } else if (viaNumber?.length === 1 && !used.has(viaNumber[0].id)) {
      matches.push({ organizationId: viaNumber[0].id, bcNumber: b.number, via: "customer_number" });
      used.add(viaNumber[0].id);
    } else unmatched.push(b);
  }
  return { matches, unmatched };
}

/** True when the stored figures differ (so unchanged customers are not rewritten every night). */
export function figuresChanged(
  current: Partial<Record<keyof SalesFigures, number | string | null>> & { sales_source?: string | null },
  next: SalesFigures,
): boolean {
  if (current.sales_source !== "erp") return true;
  return (Object.keys(next) as (keyof SalesFigures)[]).some((k) =>
    k === "sales_currency" ? current[k] !== next[k] : Number(current[k] ?? NaN) !== next[k],
  );
}
