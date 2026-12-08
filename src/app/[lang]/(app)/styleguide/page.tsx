import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Badge, ClassBadge, OrganizationStatusBadge, VisitStateBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, KeyInfoCard, SectionTitle } from "@/components/ui/Card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/Field";
import { KpiRow, KpiTile } from "@/components/ui/Kpi";
import { EmptyState, Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { getCurrentUser } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/format";
import { DemoDialog } from "./DemoDialog";
import { Swatches } from "./Swatches";

export const metadata: Metadata = { title: "Stilguide" };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </Card>
  );
}

export default function StyleguidePage() {
  return (
    <Suspense fallback={null}>
      <Styleguide />
    </Suspense>
  );
}

async function Styleguide() {
  const user = await getCurrentUser();
  if (!user.isAdmin) notFound();
  return (
    <>
      <PageHeader eyebrow="Designsystem" title="Stilguide" actions={<Button icon={<Plus size={18} aria-hidden />}>Primær handling</Button>}>
        <p className="mt-3 max-w-2xl text-ink-muted">
          Alle farver, skrifttyper og komponenter samlet ét sted. Farverne defineres kun i <code>src/theme/tokens.css</code>.
        </p>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <Section title="Farver"><Swatches /></Section>

        <Section title="Typografi">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">Sektionsmærkat · versaler</p>
            <h1 className="text-3xl">Overskrift 1 · Work Sans 700</h1>
            <h2 className="text-xl">Overskrift 2 · Work Sans 700</h2>
            <h3 className="text-lg">Overskrift 3 · Work Sans 700</h3>
            <p>Brødtekst 16 px · Work Sans 400. Æ, Ø og Å vises korrekt: Ærøskøbing, Øster Hurup, Åbenrå.</p>
            <p className="text-ink-muted">Sekundær tekst til forklaringer og hjælpetekster.</p>
            <p className="text-accent-text font-semibold">Orange tekst bruger den mørke orange.</p>
            <p className="tabular">Tabeltal: {formatMoney(1234567)} · {formatMoney(89000)} · {formatDate("2026-02-28")}</p>
          </div>
        </Section>

        <Section title="Logo og navn">
          <div className="flex flex-wrap items-center gap-6">
            <BrandLogo />
            <div className="rounded-card bg-navy p-4"><BrandLogo onNavy /></div>
          </div>
          <p className="mt-3 text-sm text-ink-muted">Logoet skiftes ved at erstatte filerne i <code>public/brand/</code> (se <code>logo</code> i <code>src/config/app.ts</code>).</p>
        </Section>

        <Section title="Knapper">
          <div className="flex flex-wrap gap-3">
            <Button>Primær</Button>
            <Button variant="secondary">Sekundær</Button>
            <Button variant="ghost">Diskret</Button>
            <Button variant="danger">Slet</Button>
            <Button disabled>Deaktiveret</Button>
            <Button size="lg">Stor (mobil)</Button>
          </div>
        </Section>

        <Section title="Formularfelter">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field id="sg-name" label="Kundenavn" required><Input id="sg-name" placeholder="Fx Eksempel A/S" /></Field>
            <Field id="sg-cvr" label="CVR / reg.nr." error="Danske CVR-numre er 8 cifre"><Input id="sg-cvr" defaultValue="1234" error="Danske CVR-numre er 8 cifre" /></Field>
            <Field id="sg-class" label="Kundeklasse" hint="Styrer besøgsfrekvensen">
              <Select id="sg-class" hint="Styrer besøgsfrekvensen" options={[{ value: "A", label: "Klasse A" }, { value: "B", label: "Klasse B" }]} />
            </Field>
            <Field id="sg-date" label="Dato"><Input id="sg-date" type="date" defaultValue="2026-11-26" /></Field>
            <Field id="sg-notes" label="Referat" className="md:col-span-2"><Textarea id="sg-notes" rows={3} /></Field>
            <Checkbox id="sg-check" label="Primær kontakt" />
          </div>
        </Section>

        <Section title="Badges">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2"><ClassBadge value="A" /><ClassBadge value="B" /><ClassBadge value="C" /></div>
            <div className="flex flex-wrap items-center gap-2">
              <OrganizationStatusBadge value="active" /><OrganizationStatusBadge value="prospect" /><OrganizationStatusBadge value="inactive" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <VisitStateBadge state="overdue" /><VisitStateBadge state="never_visited" /><VisitStateBadge state="due_soon" />
              <VisitStateBadge state="ok" /><VisitStateBadge state="ok" planned /><VisitStateBadge state="none" />
            </div>
            <div className="flex flex-wrap items-center gap-2"><Badge tone="navyTint">Lead</Badge><Badge tone="navy">Salgsmulighed</Badge><Badge tone="ok">Vundet</Badge></div>
          </div>
        </Section>

        <KeyInfoCard title="Nøgleinfo">Rammeaftale til og med 31.12.2027. Ring altid til indkøbschefen før besøg. Leveringstid aftalt til 3 uger.</KeyInfoCard>

        <div>
          <p className="mb-2 text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">KPI-felter (dashboard)</p>
          <KpiRow>
            <KpiTile label="Forfaldne besøg" value="7" />
            <KpiTile label="Åbne leads" value="12" />
            <KpiTile label="Åbne salgsmuligheder" value={formatMoney(2450000)} />
            <KpiTile label="Vundet i år" value="9" note={formatMoney(1830000)} />
          </KpiRow>
        </div>

        <Section title="Tabel">
          <Table caption="Eksempel på tabel">
            <thead><tr><Th>Kunde</Th><Th>Klasse</Th><Th>Næste besøg</Th><Th className="text-right">Potentiale</Th></tr></thead>
            <tbody>
              <Tr><Td className="font-semibold text-navy">Eksempel Vinduer A/S</Td><Td><ClassBadge value="A" /></Td><Td><VisitStateBadge state="overdue" /></Td><Td className="text-right">{formatMoney(450000)}</Td></Tr>
              <Tr><Td className="font-semibold text-navy">Møbelhuset ApS</Td><Td><ClassBadge value="B" /></Td><Td><VisitStateBadge state="due_soon" /></Td><Td className="text-right">{formatMoney(120000)}</Td></Tr>
              <Tr><Td className="font-semibold text-navy">Trappe & Co</Td><Td><ClassBadge value="C" /></Td><Td><VisitStateBadge state="ok" planned /></Td><Td className="text-right">{formatMoney(35000)}</Td></Tr>
            </tbody>
          </Table>
        </Section>

        <Section title="Beskeder og dialog">
          <div className="flex flex-col gap-3">
            <Notice kind="info">Information til brugeren.</Notice>
            <Notice kind="success">Kunden er gemt.</Notice>
            <Notice kind="error">Kunne ikke gemme. Prøv igen.</Notice>
            <EmptyState title="Ingen kunder matcher">Prøv en anden søgning.</EmptyState>
            <div><DemoDialog /></div>
          </div>
        </Section>
      </div>
    </>
  );
}
