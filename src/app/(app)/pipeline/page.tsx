import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { KpiRow, KpiTile } from "@/components/ui/Kpi";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/components/ui/cn";
import { Pipeline } from "@/components/sales/Pipeline";
import { getCurrentUser } from "@/lib/auth";
import { listUsers } from "@/lib/data/organizations";
import { listSalesCases } from "@/lib/data/sales";
import { createClient } from "@/lib/supabase/server";
import { addDaysIso, formatMoneyTotals, toDanishIsoDate } from "@/lib/format";

export const metadata: Metadata = { title: "Pipeline" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function PipelinePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<><PageHeader eyebrow="Salg" title="Pipeline" /><LoadingBlock /></>}>
      <PipelineContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PipelineContent({ searchParams }: { searchParams: SearchParams }) {
  const [sp, user] = await Promise.all([searchParams, getCurrentUser()]);
  const today = toDanishIsoDate(); // after the request data above, so it is computed per request
  const view = one(sp.visning) === "liste" ? "liste" : "tavle";
  const owner = /^[0-9a-f-]{36}$/i.test(one(sp.ejer)) ? one(sp.ejer) : "";
  const q = one(sp.q).slice(0, 100);
  const period = ["30", "aar", "alle"].includes(one(sp.afsluttet)) ? one(sp.afsluttet) : "aar";
  const closedSince = period === "30" ? addDaysIso(today, -30) : period === "aar" ? `${today.slice(0, 4)}-01-01` : "1900-01-01";

  const supabase = await createClient();
  const [users, rows, orgs] = await Promise.all([
    listUsers(),
    listSalesCases({ owner, q, closedSince }),
    supabase.from("organizations").select("id, name, annual_potential_currency").order("name").limit(5000),
  ]);

  const leads = rows.filter((r) => r.stage === "lead");
  const opps = rows.filter((r) => r.stage === "opportunity");
  const closed = rows.filter((r) => r.stage === "closed");
  const won = closed.filter((r) => r.outcome === "won");
  const sum = (xs: typeof rows, field: "amount" | "final_amount") => formatMoneyTotals(xs.map((r) => ({ currency: r.currency, amount: r[field] })));
  const late = opps.filter((r) => r.expected_close_date && r.expected_close_date < today).length;
  const viewHref = (v: string) => {
    const p = new URLSearchParams();
    if (v === "liste") p.set("visning", "liste");
    if (owner) p.set("ejer", owner);
    if (q) p.set("q", q);
    if (period !== "aar") p.set("afsluttet", period);
    const s = p.toString();
    return s ? `?${s}` : "?";
  };

  return (
    <>
      <PageHeader
        eyebrow="Salg"
        title="Pipeline"
        actions={
          <div className="flex rounded-control border border-line bg-white p-1" role="group" aria-label="Visning">
            {(["tavle", "liste"] as const).map((v) => (
              <Link key={v} href={viewHref(v)} aria-current={view === v ? "true" : undefined}
                className={cn("inline-flex min-h-10 items-center rounded-[6px] px-4 font-semibold", view === v ? "bg-navy text-on-navy" : "text-navy hover:bg-navy-tint")}>
                {v === "tavle" ? "Tavle" : "Liste"}
              </Link>
            ))}
          </div>
        }
      />

      <div className="flex flex-col gap-6">
        <KpiRow>
          <KpiTile label="Åbne leads" value={leads.length} />
          <KpiTile label="Åbne salgsmuligheder" value={<span className="text-xl sm:text-2xl">{sum(opps, "amount")}</span>}
            note={<>{opps.length} sager{late > 0 && <span className="font-semibold text-overdue"> · {late} med overskredet lukkedato</span>}</>} />
          <KpiTile label={period === "30" ? "Vundet, 30 dage" : period === "aar" ? `Vundet i ${today.slice(0, 4)}` : "Vundet i alt"}
            value={won.length} note={sum(won, "final_amount")} />
          <KpiTile label="Tabt / annulleret" value={`${closed.filter((r) => r.outcome === "lost").length} / ${closed.filter((r) => r.outcome === "cancelled").length}`} />
        </KpiRow>

        <form method="get" className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]" role="search">
          {view === "liste" && <input type="hidden" name="visning" value="liste" />}
          <div>
            <label htmlFor="q" className="text-sm font-semibold">Kunde eller titel</label>
            <input id="q" name="q" type="search" defaultValue={q} className="min-h-11 w-full rounded-control border border-line bg-white px-3" />
          </div>
          <div>
            <label htmlFor="ejer" className="text-sm font-semibold">Ejer</label>
            <Select id="ejer" defaultValue={owner} placeholder="Alle" options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
          </div>
          <div>
            <label htmlFor="afsluttet" className="text-sm font-semibold">Vis afsluttede</label>
            <Select id="afsluttet" defaultValue={period}
              options={[{ value: "30", label: "Seneste 30 dage" }, { value: "aar", label: "I år" }, { value: "alle", label: "Alle" }]} />
          </div>
          <button type="submit" className={buttonClasses("secondary")}>Filtrér</button>
        </form>

        <Pipeline
          rows={rows}
          view={view}
          users={users.map((u) => ({ id: u.id, name: u.full_name }))}
          customers={(orgs.data ?? []).map((o) => ({ id: o.id, name: o.name, currency: o.annual_potential_currency }))}
          currentUserId={user.id}
          canWrite={user.canWrite}
        />
      </div>
    </>
  );
}
