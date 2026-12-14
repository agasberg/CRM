"use client";
import { SlidersHorizontal, Search, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui/Field";
import { buttonClasses } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { industryFilters, visitFilters } from "@/domain/organizations/list-params";
import { competitorFilterLabel, competitorFilters, type CompetitorFilterKey } from "@/domain/organizations/competitors";
import type { ListParams } from "@/domain/organizations/list-params";

type Props = {
  params: ListParams;
  users: { id: string; full_name: string }[];
  markets: string[];
  groups: { id: string; name: string }[];
  /** The logged-in user, for the "Mine kunder" shortcut. */
  meId: string;
  /** For the "Konkurrent" filter (fase 14). */
  competitors?: { id: string; name: string; is_active: boolean }[];
  /** Page the filters belong to: the list (default) or the map. */
  basePath?: "/kunder" | "/kort";
};

/**
 * Search and filters for the customer list. A normal GET form, so it works
 * without JavaScript; with JavaScript, filters apply as soon as they change.
 * Shortcut: press "/" anywhere to jump to the search field.
 */
export function ListFilters({ params, users, markets, groups, meId, competitors = [], basePath = "/kunder" }: Props) {
  const messages = useMessages();
  const m = messages.customers.filters;
  const visitOptions = (Object.keys(visitFilters) as (keyof typeof visitFilters)[]).map((value) => ({ value, label: m.visit[value] }));
  // Special answers first, then the competitors (inactive ones only when chosen).
  const competitorOptions = [
    ...(Object.keys(competitorFilters) as CompetitorFilterKey[]).map((value) => ({ value, label: competitorFilterLabel(messages, value, competitors) })),
    ...competitors.filter((c) => c.is_active || c.id === params.konkurrent).map((c) => ({ value: c.id, label: c.is_active ? c.name : `${c.name} ${messages.competitors.inactive}` })),
  ];
  const industryOptions = industryFilters.map((value) => ({
    value,
    label: value === "ikke-udfyldt" ? m.industryMissing : messages.labels.industry[value],
  }));
  const formRef = useRef<HTMLFormElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = () => formRef.current?.requestSubmit();
  const hasFilters = params.q || params.ansvarlig || params.klasse || params.status || params.marked || params.branche || params.besoeg || params.koncern || params.konkurrent;
  const activeSelects = [params.ansvarlig, params.klasse, params.status, params.marked, params.branche, params.besoeg, params.koncern, params.konkurrent].filter(Boolean).length;
  // On phones the filters are folded away behind a button to leave room for the list.
  const [showFilters, setShowFilters] = useState(activeSelects > 0);

  return (
    <form ref={formRef} method="get" action={basePath} role="search" className="mb-4 flex flex-col gap-3">
      <input type="hidden" name="sort" value={params.sort} />
      <input type="hidden" name="retning" value={params.retning} />
      <div className="relative">
        <label htmlFor="q" className="sr-only">
          {m.searchLabel}
        </label>
        <Search size={20} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
        <input
          ref={searchRef}
          id="q"
          name="q"
          type="search"
          defaultValue={params.q}
          placeholder={m.searchPlaceholder}
          aria-keyshortcuts="/"
          className="min-h-12 w-full rounded-control border border-line bg-white pr-3 pl-10 text-base hover:border-ink-muted"
        />
      </div>
      <div className="flex flex-wrap gap-2 lg:order-last">
        <button
          type="button"
          className={buttonClasses("secondary", "md", "lg:hidden")}
          aria-expanded={showFilters}
          aria-controls="list-filters"
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal size={18} aria-hidden /> {m.filters}{activeSelects > 0 ? ` (${activeSelects})` : ""}
        </button>
        <button type="submit" className={buttonClasses("secondary")}>{m.search}</button>
        <Link href={params.ansvarlig === meId ? basePath : `${basePath}?ansvarlig=${meId}`}
          className={buttonClasses(params.ansvarlig === meId ? "primary" : "ghost")} aria-current={params.ansvarlig === meId ? "page" : undefined}>
          <UserRound size={18} aria-hidden /> {m.mine}
        </Link>
        {hasFilters && (
          <Link href={basePath} className={buttonClasses("ghost")}>
            <X size={18} aria-hidden /> {m.reset}
          </Link>
        )}
      </div>
      <div id="list-filters" className={`${showFilters ? "grid" : "hidden"} grid-cols-1 gap-3 sm:grid-cols-2 lg:grid lg:grid-cols-4`}>
        <Select id="ansvarlig" aria-label={m.manager} defaultValue={params.ansvarlig} onChange={submit}
          placeholder={m.allManagers} options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
        <Select id="klasse" aria-label={m.customerClass} defaultValue={params.klasse} onChange={submit}
          placeholder={m.allClasses} options={toOptions(messages.labels.customerClass).map((o) => ({ ...o, label: m.classOption(o.label) }))} />
        <Select id="status" aria-label={m.status} defaultValue={params.status} onChange={submit}
          placeholder={m.allStatuses} options={toOptions(messages.labels.organizationStatus)} />
        <Select id="marked" aria-label={m.market} defaultValue={params.marked} onChange={submit}
          placeholder={m.allMarkets} options={markets.map((m) => ({ value: m, label: m }))} />
        <Select id="branche" aria-label={m.industry} defaultValue={params.branche} onChange={submit}
          placeholder={m.allIndustries} options={industryOptions} />
        <Select id="besoeg" aria-label={m.visitStatus} defaultValue={params.besoeg} onChange={submit}
          placeholder={m.allVisitStatuses} options={visitOptions} />
        {(groups.length > 0 || params.koncern) && (
          <Select id="koncern" aria-label={m.group} defaultValue={params.koncern} onChange={submit}
            placeholder={m.allGroups} options={groups.map((g) => ({ value: g.id, label: g.name }))} />
        )}
        <Select id="konkurrent" aria-label={messages.competitors.filter.label} defaultValue={params.konkurrent} onChange={submit}
          placeholder={messages.competitors.filter.all} options={competitorOptions} />
      </div>
    </form>
  );
}
