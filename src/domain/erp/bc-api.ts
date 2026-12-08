/**
 * Reads customers, sales invoices and sales credit memos from the Business Central
 * API v2.0 (read-only). Sign-in is an app registration in Microsoft Entra ID
 * ("client credentials"); see docs/business-central.md.
 *
 * `fetchFn` can be replaced in tests.
 */
import { monthsBefore, type BcCustomer, type BcDocument } from "./business-central";

export type BcConfig = {
  tenantId: string;
  environment: string; // e.g. "Production"
  clientId: string;
  clientSecret: string;
  companyId?: string;
  companyName?: string;
};

type Fetch = typeof fetch;

/** Builds the config from environment variables; lists the missing ones in Danish. */
export function bcConfigFromEnv(env: Record<string, string | undefined>): BcConfig {
  const need = ["BC_TENANT_ID", "BC_ENVIRONMENT", "BC_CLIENT_ID", "BC_CLIENT_SECRET"];
  const missing = need.filter((k) => !env[k]);
  if (!env.BC_COMPANY_ID && !env.BC_COMPANY_NAME) missing.push("BC_COMPANY_ID eller BC_COMPANY_NAME");
  if (missing.length) throw new Error(`Mangler indstillinger til Business Central: ${missing.join(", ")}`);
  return {
    tenantId: env.BC_TENANT_ID!, environment: env.BC_ENVIRONMENT!, clientId: env.BC_CLIENT_ID!,
    clientSecret: env.BC_CLIENT_SECRET!, companyId: env.BC_COMPANY_ID, companyName: env.BC_COMPANY_NAME,
  };
}

export class BcApi {
  private token: string | null = null;
  private companyId: string | null = null;

  constructor(private cfg: BcConfig, private fetchFn: Fetch = fetch) {}

  private get base() {
    return `https://api.businesscentral.dynamics.com/v2.0/${encodeURIComponent(this.cfg.tenantId)}/${encodeURIComponent(this.cfg.environment)}/api/v2.0`;
  }

  private async getToken(): Promise<string> {
    if (this.token) return this.token;
    const res = await this.fetchFn(`https://login.microsoftonline.com/${encodeURIComponent(this.cfg.tenantId)}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: this.cfg.clientId,
        client_secret: this.cfg.clientSecret,
        scope: "https://api.businesscentral.dynamics.com/.default",
      }),
    });
    if (!res.ok) throw new Error(`Login til Business Central fejlede (${res.status}). Tjek BC_CLIENT_ID, BC_CLIENT_SECRET og BC_TENANT_ID.`);
    const body = (await res.json()) as { access_token?: string };
    if (!body.access_token) throw new Error("Login til Business Central gav ingen adgangsnøgle.");
    this.token = body.access_token;
    return this.token;
  }

  /** GET all pages of a collection (follows @odata.nextLink). */
  private async getAll<T>(url: string): Promise<T[]> {
    const out: T[] = [];
    let next: string | undefined = url;
    for (let page = 0; next && page < 10000; page++) {
      const res: Response = await this.fetchFn(next, {
        headers: { Authorization: `Bearer ${await this.getToken()}`, Accept: "application/json" },
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Business Central svarede ${res.status} på ${new URL(next).pathname}: ${text.slice(0, 300)}`);
      }
      const body = (await res.json()) as { value: T[]; "@odata.nextLink"?: string };
      out.push(...body.value);
      next = body["@odata.nextLink"];
    }
    return out;
  }

  async company(): Promise<string> {
    if (this.companyId) return this.companyId;
    if (this.cfg.companyId) return (this.companyId = this.cfg.companyId);
    const companies = await this.getAll<{ id: string; name: string; displayName: string }>(`${this.base}/companies`);
    const wanted = this.cfg.companyName!.trim().toLowerCase();
    const hit = companies.find((c) => c.name.toLowerCase() === wanted || c.displayName?.toLowerCase() === wanted);
    if (!hit) throw new Error(`Firmaet "${this.cfg.companyName}" findes ikke i Business Central. Findes: ${companies.map((c) => c.name).join(", ")}`);
    return (this.companyId = hit.id);
  }

  async customers(): Promise<BcCustomer[]> {
    const rows = await this.getAll<{ number: string; displayName: string; currencyCode: string }>(
      `${this.base}/companies(${await this.company()})/customers?$select=number,displayName,currencyCode`,
    );
    return rows.map((r) => ({ number: r.number, displayName: r.displayName, currencyCode: r.currencyCode || null }));
  }

  /**
   * Posted invoices and credit memos from the last 36 months (drafts excluded).
   * Lines (for m³) are only fetched for the last 12 months to keep it light.
   */
  async salesDocuments(asOf: string): Promise<BcDocument[]> {
    const c = await this.company();
    const from36 = monthsBefore(asOf, 36);
    const from12 = monthsBefore(asOf, 12);
    type Head = { number: string; customerNumber: string; currencyCode: string; totalAmountExcludingTax: number; status: string };
    type Inv = Head & { invoiceDate: string; salesInvoiceLines?: BcLineRaw[] };
    type Cm = Head & { creditMemoDate: string; salesCreditMemoLines?: BcLineRaw[] };
    type BcLineRaw = { lineType: string; quantity: number; unitOfMeasureCode: string };
    const head = "$select=number,customerNumber,currencyCode,totalAmountExcludingTax,status";
    const lines = (nav: string) => `&$expand=${nav}($select=lineType,quantity,unitOfMeasureCode)`;
    // from < date <= to, posted documents only
    const range = (field: string, from: string, to: string) => `&$filter=${field} gt ${from} and ${field} le ${to} and status ne 'Draft'`;

    const [invOld, invNew, cmOld, cmNew] = await Promise.all([
      this.getAll<Inv>(`${this.base}/companies(${c})/salesInvoices?${head},invoiceDate${range("invoiceDate", from36, from12)}`),
      this.getAll<Inv>(`${this.base}/companies(${c})/salesInvoices?${head},invoiceDate${range("invoiceDate", from12, asOf)}${lines("salesInvoiceLines")}`),
      this.getAll<Cm>(`${this.base}/companies(${c})/salesCreditMemos?${head},creditMemoDate${range("creditMemoDate", from36, from12)}`),
      this.getAll<Cm>(`${this.base}/companies(${c})/salesCreditMemos?${head},creditMemoDate${range("creditMemoDate", from12, asOf)}${lines("salesCreditMemoLines")}`),
    ]);
    const map = (kind: BcDocument["kind"], date: string, h: Head, l?: BcLineRaw[]): BcDocument => ({
      kind, number: h.number, customerNumber: h.customerNumber, date, currencyCode: h.currencyCode || null,
      amountExcludingTax: Number(h.totalAmountExcludingTax) || 0,
      lines: l?.map((x) => ({ lineType: x.lineType, quantity: Number(x.quantity) || 0, unitOfMeasureCode: x.unitOfMeasureCode || null })),
    });
    return [
      ...invOld.map((d) => map("invoice", d.invoiceDate, d)),
      ...invNew.map((d) => map("invoice", d.invoiceDate, d, d.salesInvoiceLines ?? [])),
      ...cmOld.map((d) => map("credit_memo", d.creditMemoDate, d)),
      ...cmNew.map((d) => map("credit_memo", d.creditMemoDate, d, d.salesCreditMemoLines ?? [])),
    ];
  }
}
