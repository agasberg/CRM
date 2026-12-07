"use client";
import { CalendarPlus, CalendarX, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { VisitStateBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { interactionTypeLabel, visitExemptionReasonLabel, type VisitState } from "@/i18n/da";
import { addDaysIso, formatDate, toDanishIsoDate } from "@/lib/format";
import { cancelPlannedVisit, planVisit } from "@/app/(app)/kunder/[id]/actions";
import type { PlannedVisit } from "@/lib/data/customer-card";
import type { FieldErrors } from "@/domain/organizations/schema";
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

export type VisitInfo = {
  status: Enums["organization_status"];
  customerClass: Enums["customer_class"];
  intervalMonths: number | null;
  nextVisitOn: string | null;
  source: string | null;
  state: VisitState;
  lastPhysicalVisitOn: string | null;
  lastContactOn: string | null;
  lastContactType: Enums["interaction_type"] | null;
  policy: Enums["visit_policy"];
  exemptionReason: Enums["visit_exemption_reason"] | null;
  exemptionNote: string | null;
  reviewOn: string | null;
  openOpportunities: number;
  /** Date the class interval requires the next visit (ignoring planned visits). */
  dueByClassOn: string | null;
  /** A planned visit exists, but later than the class requires. */
  plannedAfterDue: boolean;
};

/** The "Besøg" box on the customer card: next visit, planned visits, exemption. */
export function VisitPanel({ orgId, info, planned, canWrite }: { orgId: string; info: VisitInfo; planned: PlannedVisit[]; canWrite: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; date: string } | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const today = toDanishIsoDate();

  const sourceText =
    info.source === "planned" ? "Planlagt"
    : info.source === "calculated" ? `Beregnet: seneste besøg + ${info.intervalMonths} mdr. (klasse ${info.customerClass})`
    : "";

  function save(formData: FormData) {
    if (!editing) return;
    start(async () => {
      const res = await planVisit(orgId, editing.id, formData);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        return;
      }
      setErrors({});
      setEditing(null);
      setNotice({ kind: "success", text: res.message ?? "Gemt." });
      router.refresh();
    });
  }

  return (
    <Card>
      <SectionTitle>Besøg</SectionTitle>
      {notice && <Notice kind={notice.kind} className="mb-3">{notice.text}</Notice>}
      <dl className="flex flex-col gap-4">
        <div>
          <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">Næste besøg</dt>
          <dd className="mt-1 flex flex-col items-start gap-1">
            {info.nextVisitOn && <span className="text-lg font-semibold tabular">{formatDate(info.nextVisitOn)}</span>}
            {sourceText && <span className="text-sm text-ink-muted">{sourceText}</span>}
            {info.state !== "none" && <VisitStateBadge state={info.state} plannedLate={info.plannedAfterDue} />}
            {info.plannedAfterDue && info.dueByClassOn && (
              <span className="text-sm text-soon">
                Klasse {info.customerClass} kræver besøg senest {formatDate(info.dueByClassOn)}. Det planlagte besøg ligger efter
                {info.dueByClassOn < today ? ", så kunden tæller som forfalden." : "."}
              </span>
            )}
            {info.state === "none" && !info.nextVisitOn && (
              <span className="text-ink-muted">Kun aktive kunder får automatiske besøg. Et besøg kan planlægges manuelt.</span>
            )}
          </dd>
        </div>

        {info.policy === "none" && (
          <div className="rounded-control bg-neutral-bg p-3 text-sm">
            <p className="font-semibold">Ingen faste besøg: {info.exemptionReason && visitExemptionReasonLabel[info.exemptionReason]}</p>
            {info.exemptionNote && <p>{info.exemptionNote}</p>}
            {info.reviewOn && (
              <p className={info.reviewOn <= today ? "font-semibold text-overdue" : "text-ink-muted"}>
                Genovervejes {formatDate(info.reviewOn)}{info.reviewOn <= today ? " – tid til at tage stilling" : ""}
              </p>
            )}
            <p className="text-ink-muted">Ændres under Rediger → Besøgsfrekvens.</p>
          </div>
        )}

        {planned.length > 0 && (
          <div>
            <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">Planlagte besøg</dt>
            <dd>
              <ul className="mt-1 flex flex-col">
                {planned.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-b-0">
                    <span>
                      <span className={`font-semibold tabular ${p.planned_on < today ? "text-overdue" : ""}`}>{formatDate(p.planned_on)}</span>
                      {p.planned_on < today && <span className="text-sm text-overdue"> (overskredet)</span>}
                      {p.note && <span className="block text-sm text-ink-muted">{p.note}</span>}
                    </span>
                    <span className="flex flex-wrap gap-1">
                      <a href={`/api/kalender/besoeg/${p.id}`} download title="Hent som kalenderfil (Outlook, Google, iPhone)"
                        className="inline-flex min-h-10 items-center gap-1 rounded-control px-2 text-sm font-semibold text-navy hover:bg-navy-tint">
                        <CalendarPlus size={16} aria-hidden /> Kalender<span className="sr-only">: besøg {formatDate(p.planned_on)}</span>
                      </a>
                      {canWrite && (
                        <>
                        <Button variant="ghost" className="min-h-10 px-2 text-sm" icon={<Pencil size={16} aria-hidden />}
                          onClick={() => setEditing({ id: p.id, date: p.planned_on })}>Flyt</Button>
                        <Button variant="ghost" className="min-h-10 px-2 text-sm text-overdue" icon={<CalendarX size={16} aria-hidden />} disabled={pending}
                          onClick={() => start(async () => {
                            const res = await cancelPlannedVisit(orgId, p.id);
                            setNotice({ kind: res.ok ? "success" : "error", text: res.message ?? "" });
                            router.refresh();
                          })}>Aflys</Button>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}

        <div>
          <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">Seneste fysiske besøg</dt>
          <dd>{info.lastPhysicalVisitOn ? formatDate(info.lastPhysicalVisitOn) : <span className="text-ink-muted">–</span>}</dd>
        </div>
        <div>
          <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">Seneste kontakt (alle typer)</dt>
          <dd>{info.lastContactOn ? `${formatDate(info.lastContactOn)} · ${info.lastContactType ? interactionTypeLabel[info.lastContactType] : ""}` : <span className="text-ink-muted">–</span>}</dd>
        </div>
        <div>
          <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">Åbne salgsmuligheder</dt>
          <dd className="tabular">{info.openOpportunities}</dd>
        </div>
      </dl>

      {canWrite && (
        editing ? (
          <form action={save} className="mt-4 flex flex-col gap-3 rounded-control bg-cream p-4" noValidate>
            <Field id="planned_on" label={editing.id ? "Ny dato" : "Dato for besøg"} error={errors.planned_on}>
              <Input id="planned_on" type="date" defaultValue={editing.date} min={today} error={errors.planned_on} autoFocus />
            </Field>
            {!editing.id && (
              <Field id="plan-note" label="Note (valgfri)">
                <Input id="plan-note" name="note" placeholder="fx Gennemgang af rammeaftale" />
              </Field>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={pending}>{editing.id ? "Flyt besøg" : "Planlæg"}</Button>
              <Button variant="ghost" onClick={() => { setEditing(null); setErrors({}); }}>Annullér</Button>
            </div>
          </form>
        ) : (
          <Button variant="secondary" className="mt-4" icon={<CalendarPlus size={18} aria-hidden />}
            onClick={() => setEditing({ id: null, date: info.nextVisitOn && info.nextVisitOn >= today ? info.nextVisitOn : addDaysIso(today, 7) })}>
            Planlæg besøg
          </Button>
        )
      )}
    </Card>
  );
}
