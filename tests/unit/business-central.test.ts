import { describe, expect, it } from "vitest";
import { aggregateSales, figuresChanged, matchCustomers, monthsBefore, type BcDocument } from "@/domain/erp/business-central";
import { BcApi, bcConfigFromEnv } from "@/domain/erp/bc-api";

const opts = { asOf: "2026-12-08", localCurrency: "DKK", m3Units: ["M3"] };
const inv = (customerNumber: string, date: string, amount: number, extra: Partial<BcDocument> = {}): BcDocument => ({
  kind: "invoice", number: `F-${date}`, customerNumber, date, currencyCode: "", amountExcludingTax: amount, ...extra,
});

describe("Business Central: sales figures", () => {
  it("counts months back from the as-of date, clamping month ends", () => {
    expect(monthsBefore("2026-12-08", 12)).toBe("2025-12-08");
    expect(monthsBefore("2026-05-31", 3)).toBe("2026-02-28");
    expect(monthsBefore("2028-05-31", 3)).toBe("2028-02-29");
  });

  it("sums invoices minus credit memos into rolling 12/24/36 months and m³ for 12 months", () => {
    const { figures, warnings } = aggregateSales(
      [{ number: "10000", displayName: "Fjordlys", currencyCode: null }, { number: "20000", displayName: "Tom", currencyCode: "EUR" }],
      [
        inv("10000", "2026-11-30", 100000, { lines: [
          { lineType: "Item", quantity: 120, unitOfMeasureCode: "m3" },
          { lineType: "Item", quantity: 50, unitOfMeasureCode: "STK" },
          { lineType: "Comment", quantity: 0, unitOfMeasureCode: null },
        ] }),
        { ...inv("10000", "2026-12-01", 10000, { lines: [{ lineType: "Item", quantity: 12, unitOfMeasureCode: "M3" }] }), kind: "credit_memo" },
        inv("10000", "2025-12-08", 5000), // exactly 12 months back: belongs to 24 months, not 12
        inv("10000", "2024-06-01", 20000), // 36 months only
        inv("10000", "2023-12-09", 1000),
        inv("10000", "2023-12-08", 999999), // older than 36 months
        inv("10000", "2026-12-09", 999999), // after the as-of date
        inv("10000", "2026-10-01", 7777, { currencyCode: "EUR" }), // other currency
        inv("99999", "2026-10-01", 5), // unknown customer
      ],
      opts,
    );
    expect(figures.get("10000")).toEqual({
      sales_12m_amount: 90000, sales_24m_amount: 95000, sales_36m_amount: 116000, sales_12m_volume_m3: 108, sales_currency: "DKK",
    });
    expect(figures.get("20000")).toEqual({ sales_12m_amount: 0, sales_24m_amount: 0, sales_36m_amount: 0, sales_12m_volume_m3: 0, sales_currency: "EUR" });
    expect(warnings).toEqual([{ customerNumber: "10000", document: "F-2026-10-01", message: "Bilaget er i EUR, kunden i DKK. Bilaget er ikke talt med." }]);
  });

  it("only rewrites customers whose figures changed", () => {
    const next = { sales_12m_amount: 1, sales_24m_amount: 2, sales_36m_amount: 3, sales_12m_volume_m3: 0, sales_currency: "DKK" };
    expect(figuresChanged({ ...next, sales_source: "erp" }, next)).toBe(false);
    expect(figuresChanged({ ...next, sales_12m_amount: "1.00", sales_source: "erp" } as never, next)).toBe(false);
    expect(figuresChanged({ ...next, sales_source: "manual" }, next)).toBe(true);
    expect(figuresChanged({ ...next, sales_36m_amount: 4, sales_source: "erp" }, next)).toBe(true);
  });
});

describe("Business Central: matching customers", () => {
  it("uses the BC number first, then a unique internal customer number", () => {
    const { matches, unmatched } = matchCustomers(
      [
        { number: "10000", displayName: "A", currencyCode: null },
        { number: "20000", displayName: "B", currencyCode: null },
        { number: "30000", displayName: "C (two CRM customers)", currencyCode: null },
        { number: "40000", displayName: "D (not in CRM)", currencyCode: null },
      ],
      [
        { id: "a", name: "A", bc_customer_no: "10000", customer_number: "X" },
        { id: "b", name: "B", bc_customer_no: null, customer_number: " 20000 " },
        { id: "c1", name: "C1", bc_customer_no: null, customer_number: "30000" },
        { id: "c2", name: "C2", bc_customer_no: null, customer_number: "30000" },
        { id: "e", name: "E", bc_customer_no: "50000", customer_number: "10000" }, // linked elsewhere: not used for 10000
      ],
    );
    expect(matches).toEqual([
      { organizationId: "a", bcNumber: "10000", via: "bc_customer_no" },
      { organizationId: "b", bcNumber: "20000", via: "customer_number" },
    ]);
    expect(unmatched.map((u) => u.number)).toEqual(["30000", "40000"]);
  });
});

describe("Business Central: API client", () => {
  it("explains which settings are missing", () => {
    expect(() => bcConfigFromEnv({ BC_TENANT_ID: "t" })).toThrow(/BC_ENVIRONMENT, BC_CLIENT_ID, BC_CLIENT_SECRET, BC_COMPANY_ID eller BC_COMPANY_NAME/);
  });

  it("signs in, finds the company by name, follows paging and maps documents", async () => {
    const calls: string[] = [];
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("login.microsoftonline.com")) {
        expect(String(init?.body)).toContain("grant_type=client_credentials");
        return json({ access_token: "tok" });
      }
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok");
      if (url.endsWith("/companies")) return json({ value: [{ id: "c-1", name: "VTI A/S", displayName: "VTI" }] });
      if (url.includes("/customers?")) {
        return url.includes("page=2")
          ? json({ value: [{ number: "20000", displayName: "B", currencyCode: "EUR" }] })
          : json({ value: [{ number: "10000", displayName: "A", currencyCode: "" }], "@odata.nextLink": "https://api.businesscentral.dynamics.com/x/customers?page=2" });
      }
      if (url.includes("/salesInvoices?") && url.includes("$expand")) {
        return json({ value: [{ number: "F1", customerNumber: "10000", invoiceDate: "2026-11-01", currencyCode: "", totalAmountExcludingTax: 500, status: "Open",
          salesInvoiceLines: [{ lineType: "Item", quantity: 3, unitOfMeasureCode: "M3" }] }] });
      }
      return json({ value: [] });
    }) as typeof fetch;

    const api = new BcApi({ tenantId: "t", environment: "Production", clientId: "id", clientSecret: "s", companyName: "vti a/s" }, fake);
    expect(await api.customers()).toEqual([
      { number: "10000", displayName: "A", currencyCode: null },
      { number: "20000", displayName: "B", currencyCode: "EUR" },
    ]);
    const docs = await api.salesDocuments("2026-12-08");
    expect(docs).toEqual([{ kind: "invoice", number: "F1", customerNumber: "10000", date: "2026-11-01", currencyCode: null, amountExcludingTax: 500,
      lines: [{ lineType: "Item", quantity: 3, unitOfMeasureCode: "M3" }] }]);
    expect(calls.filter((u) => u.includes("login")).length).toBe(1); // token reused
    expect(calls.some((u) => u.includes("companies(c-1)/salesCreditMemos") && u.includes("status ne 'Draft'"))).toBe(true);
  });

  it("reports a failed sign-in in plain Danish", async () => {
    const api = new BcApi({ tenantId: "t", environment: "P", clientId: "id", clientSecret: "bad", companyId: "c" },
      (async () => new Response("no", { status: 401 })) as typeof fetch);
    await expect(api.customers()).rejects.toThrow(/Login til Business Central fejlede \(401\)/);
  });
});
