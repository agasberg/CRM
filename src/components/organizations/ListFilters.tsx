"use client";
import { SlidersHorizontal, Search, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui/Field";
import { buttonClasses } from "@/components/ui/Button";
import { customerClassLabel, organizationStatusLabel, toOptions } from "@/i18n/da";
import type { ListParams } from "@/domain/organizations/list-params";

type Props = {
  params: ListParams;
  users: { id: string; full_name: string }[];
  markets: string[];
  groups: { id: string; name: string }[];
  /** The logged-in user, for the "Mine kunder" shortcut. */
  meId: string;
};

const visitOptions = [
  { value: "forfalden", label: "Forfaldne (inkl. aldrig besøgt)" },
  { value: "aldrig", label: "Aldrig besøgt" },
  { value: "snart", label: "Snart" },
  { value: "iorden", label: "I orden" },
  { value: "ingen", label: "Ingen faste besøg" },
];

/**
 * Search and filters for the customer list. A normal GET form, so it works
 * without JavaScript; with JavaScript, filters apply as soon as they change.
 * Shortcut: press "/" anywhere to jump to the search field.
 */
export function ListFilters({ params, users, markets, groups, meId }: Props) {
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
  const hasFilters = params.q || params.ansvarlig || params.klasse || params.status || params.marked || params.besoeg || params.koncern;
  const activeSelects = [params.ansvarlig, params.klasse, params.status, params.marked, params.besoeg, params.koncern].filter(Boolean).length;
  // On phones the filters are folded away behind a button to leave room for the list.
  const [showFilters, setShowFilters] = useState(activeSelects > 0);

  return (
    <form ref={formRef} method="get" action="/kunder" role="search" className="mb-4 flex flex-col gap-3">
      <input type="hidden" name="sort" value={params.sort} />
      <input type="hidden" name="retning" value={params.retning} />
      <div className="relative">
        <label htmlFor="q" className="sr-only">
          Søg efter kunde, CVR, by eller kontaktperson
        </label>
        <Search size={20} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
        <input
          ref={searchRef}
          id="q"
          name="q"
          type="search"
          defaultValue={params.q}
          placeholder="Søg kunde, CVR, by, kontakt …"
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
          <SlidersHorizontal size={18} aria-hidden /> Filtre{activeSelects > 0 ? ` (${activeSelects})` : ""}
        </button>
        <button type="submit" className={buttonClasses("secondary")}>Søg</button>
        <Link href={params.ansvarlig === meId ? "/kunder" : `/kunder?ansvarlig=${meId}`}
          className={buttonClasses(params.ansvarlig === meId ? "primary" : "ghost")} aria-current={params.ansvarlig === meId ? "page" : undefined}>
          <UserRound size={18} aria-hidden /> Mine kunder
        </Link>
        {hasFilters && (
          <Link href="/kunder" className={buttonClasses("ghost")}>
            <X size={18} aria-hidden /> Nulstil filtre
          </Link>
        )}
      </div>
      <div id="list-filters" className={`${showFilters ? "grid" : "hidden"} grid-cols-1 gap-3 sm:grid-cols-2 lg:grid ${groups.length || params.koncern ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}>
        <Select id="ansvarlig" aria-label="Kundeansvarlig" defaultValue={params.ansvarlig} onChange={submit}
          placeholder="Alle ansvarlige" options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
        <Select id="klasse" aria-label="Kundeklasse" defaultValue={params.klasse} onChange={submit}
          placeholder="Alle klasser" options={toOptions(customerClassLabel).map((o) => ({ ...o, label: `Klasse ${o.label}` }))} />
        <Select id="status" aria-label="Status" defaultValue={params.status} onChange={submit}
          placeholder="Alle statusser" options={toOptions(organizationStatusLabel)} />
        <Select id="marked" aria-label="Marked" defaultValue={params.marked} onChange={submit}
          placeholder="Alle markeder" options={markets.map((m) => ({ value: m, label: m }))} />
        <Select id="besoeg" aria-label="Besøgsstatus" defaultValue={params.besoeg} onChange={submit}
          placeholder="Alle besøgsstatusser" options={visitOptions} />
        {(groups.length > 0 || params.koncern) && (
          <Select id="koncern" aria-label="Koncern" defaultValue={params.koncern} onChange={submit}
            placeholder="Alle koncerner" options={groups.map((g) => ({ value: g.id, label: g.name }))} />
        )}
      </div>
    </form>
  );
}
