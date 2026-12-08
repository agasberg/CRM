"use client";
import Link from "next/link";
import { Bookmark, BookmarkPlus, Users, X } from "lucide-react";
import { useActionState, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { deleteView, saveView, type ActionState } from "@/app/(app)/kunder/list-actions";

export type SavedView = { id: string; name: string; query: string; shared: boolean; mine: boolean };

/**
 * "Gemte visninger" above the customer list: one click brings back a search
 * with filters and sorting. Private unless shared with everyone.
 */
export function SavedViews({ views, currentQuery, canSave }: { views: SavedView[]; currentQuery: string; canSave: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const result = await saveView(prev, fd);
    if (result.ok) setOpen(false);
    return result;
  }, {});

  if (views.length === 0 && !canSave) return null;
  return (
    <div className="mb-4 flex flex-col gap-2">
      {state.ok && state.message && <Notice kind="success">{state.message}</Notice>}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Gemte visninger">
        <span className="flex items-center gap-1 text-sm font-semibold text-ink-muted">
          <Bookmark size={16} aria-hidden /> Gemte visninger:
        </span>
        {views.length === 0 && <span className="text-sm text-ink-muted">ingen endnu</span>}
        {views.map((v) => {
          const active = v.query === currentQuery;
          return (
            <span key={v.id} className={`inline-flex items-center rounded-full border ${active ? "border-navy bg-navy text-on-navy" : "border-line bg-white text-navy"}`}>
              <Link href={v.query ? `/kunder?${v.query}` : "/kunder"} aria-current={active ? "page" : undefined}
                className="inline-flex min-h-9 items-center gap-1 px-3 text-sm font-semibold">
                {v.shared && <Users size={14} aria-label="Delt med alle" />}
                {v.name}
              </Link>
              {v.mine && (
                <form action={deleteView.bind(null, v.id)}>
                  <button type="submit" className="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-row-hover hover:text-navy"
                    aria-label={`Slet visningen ${v.name}`} title="Slet visningen">
                    <X size={14} aria-hidden />
                  </button>
                </form>
              )}
            </span>
          );
        })}
        {canSave && (
          <button type="button" className={buttonClasses("ghost")} onClick={() => setOpen(true)}>
            <BookmarkPlus size={16} aria-hidden /> Gem denne visning
          </button>
        )}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title="Gem visning">
        <form action={action} className="flex flex-col gap-4">
          <p className="text-ink-muted">Gemmer den aktuelle søgning, filtrene og sorteringen, så du kan hente dem med ét klik.</p>
          <input type="hidden" name="query" value={currentQuery} />
          <Field id="view-name" label="Navn" required error={state.error}>
            <Input id="view-name" name="name" maxLength={60} placeholder="fx Mine forfaldne A-kunder" error={state.error} autoFocus />
          </Field>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="shared" className="h-5 w-5 accent-navy" />
            Del med alle brugere
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Gemmer …" : "Gem visning"}</Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>Annullér</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
