"use client";
import { ArrowDown, ArrowUp, CalendarPlus, Navigation, Route, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useFormat, useMessages } from "@/i18n/client";
import { shortestOrder, tourLengthKm, tourUrl } from "@/domain/geo/tour";
import { toDanishIsoDate } from "@/lib/format";
import { planTourVisits } from "@/app/[lang]/(app)/kort/actions";
import { tour, useTour } from "./tour-store";

/**
 * Besøgstur (fase 16), under the map: the stops in order, shortest order,
 * the route in Google Maps and planning the visits on one day.
 */
export function TourPanel({ canWrite, shownIds }: { canWrite: boolean; shownIds: string[] }) {
  const t = useMessages().map.tour;
  const f = useFormat();
  const stops = useTour();
  const [sorting, setSorting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [date, setDate] = useState(() => toDanishIsoDate());
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [planning, startPlanning] = useTransition();
  const shown = new Set(shownIds);

  function sortShortest() {
    setNote(null);
    const done = (start: { latitude: number; longitude: number } | null) => {
      tour.set(shortestOrder(tour.get(), start));
      setNote(start ? t.sortedFromHere : t.sortedFromFirst);
      setSorting(false);
    };
    if (!("geolocation" in navigator)) return done(null);
    setSorting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => done({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => done(null),
      { timeout: 8000, maximumAge: 300_000 },
    );
  }

  function plan() {
    setResult(null);
    startPlanning(async () => {
      const r = await planTourVisits(stops.map((s) => s.id), date);
      setResult(r.ok ? { ok: true, text: t.planned(r.planned, f.date(date), r.already) } : { ok: false, text: r.error });
    });
  }

  return (
    <div data-testid="tour-panel" className="mt-6">
    <Card>
      <SectionTitle
        id="besoegstur"
        actions={stops.length > 0 && (
          <Button variant="ghost" icon={<Trash2 size={16} aria-hidden />} onClick={() => { tour.clear(); setNote(null); setResult(null); }}>
            {t.clear}
          </Button>
        )}
      >
        <span className="inline-flex items-center gap-2"><Route size={20} aria-hidden /> {t.title}</span>
      </SectionTitle>

      {stops.length === 0 ? (
        <p className="max-w-prose text-ink-muted">{t.empty}</p>
      ) : (
        <>
          <p className="mb-3 text-ink-muted tabular" aria-live="polite">
            {t.summary(f.number(stops.length), stops.length === 1, f.number(Math.round(tourLengthKm(stops))))}
          </p>
          <ol aria-label={t.listLabel} className="flex flex-col divide-y divide-line border-y border-line">
            {stops.map((s, i) => (
              <li key={s.id} className="flex items-center gap-3 py-2" data-testid="tour-stop">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-navy text-sm font-bold text-white">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/kunder/${s.id}`} className="font-semibold text-navy underline">{s.name}</Link>
                  <p className="truncate text-sm text-ink-muted">
                    {[s.details, shown.has(s.id) ? null : t.notOnMap].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0">
                  <button type="button" className={buttonClasses("ghost", "md", "px-2!")} aria-label={t.up(s.name)} disabled={i === 0} onClick={() => tour.move(s.id, -1)}>
                    <ArrowUp size={18} aria-hidden />
                  </button>
                  <button type="button" className={buttonClasses("ghost", "md", "px-2!")} aria-label={t.down(s.name)} disabled={i === stops.length - 1} onClick={() => tour.move(s.id, 1)}>
                    <ArrowDown size={18} aria-hidden />
                  </button>
                  <button type="button" className={buttonClasses("ghost", "md", "px-2!")} aria-label={t.remove(s.name)} onClick={() => tour.remove(s.id)}>
                    <X size={18} aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {stops.length > 2 && (
              <Button variant="secondary" icon={<Navigation size={18} aria-hidden />} onClick={sortShortest} disabled={sorting}>
                {sorting ? t.finding : t.shortest}
              </Button>
            )}
            <a href={tourUrl(stops)} target="_blank" rel="noopener noreferrer" className={buttonClasses("primary")}>
              <Route size={18} aria-hidden /> {t.openRoute}
            </a>
          </div>
          <div aria-live="polite">{note && <p className="mt-2 text-sm text-ink-muted">{note}</p>}</div>
          <p className="mt-2 text-sm text-ink-muted">{t.routeNote}</p>

          {canWrite && (
            <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4">
              <Field id="tour-date" label={t.planDate}>
                <Input id="tour-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-auto!" />
              </Field>
              <Button variant="secondary" icon={<CalendarPlus size={18} aria-hidden />} onClick={plan} disabled={planning || !date}>
                {planning ? t.planning : t.plan(f.number(stops.length), stops.length === 1)}
              </Button>
            </div>
          )}
          <div aria-live="polite">
            {result && <Notice kind={result.ok ? "success" : "error"} className="mt-3">{result.text}</Notice>}
          </div>
        </>
      )}
    </Card>
    </div>
  );
}
