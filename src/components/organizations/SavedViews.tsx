"use client";
import Link from "next/link";
import { Bookmark, BookmarkPlus, Users, X } from "lucide-react";
import { useActionState, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { deleteView, saveView, type ActionState } from "@/app/[lang]/(app)/kunder/list-actions";
import { useMessages } from "@/i18n/client";

export type SavedView = { id: string; name: string; query: string; shared: boolean; mine: boolean };

/**
 * "Gemte visninger" above the customer list: one click brings back a search
 * with filters and sorting. Private unless shared with everyone.
 */
export function SavedViews({ views, currentQuery, canSave }: { views: SavedView[]; currentQuery: string; canSave: boolean }) {
  const messages = useMessages();
  const m = messages.customers.views;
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
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={m.label}>
        <span className="flex items-center gap-1 text-sm font-semibold text-ink-muted">
          <Bookmark size={16} aria-hidden /> {m.heading}
        </span>
        {views.length === 0 && <span className="text-sm text-ink-muted">{m.none}</span>}
        {views.map((v) => {
          const active = v.query === currentQuery;
          return (
            <span key={v.id} className={`inline-flex items-center rounded-full border ${active ? "border-navy bg-navy text-on-navy" : "border-line bg-white text-navy"}`}>
              <Link href={v.query ? `/kunder?${v.query}` : "/kunder"} aria-current={active ? "page" : undefined}
                className="inline-flex min-h-9 items-center gap-1 px-3 text-sm font-semibold">
                {v.shared && <Users size={14} aria-label={m.shared} />}
                {v.name}
              </Link>
              {v.mine && (
                <form action={deleteView.bind(null, v.id)}>
                  <button type="submit" className="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-row-hover hover:text-navy"
                    aria-label={m.deleteNamed(v.name)} title={m.delete}>
                    <X size={14} aria-hidden />
                  </button>
                </form>
              )}
            </span>
          );
        })}
        {canSave && (
          <button type="button" className={buttonClasses("ghost")} onClick={() => setOpen(true)}>
            <BookmarkPlus size={16} aria-hidden /> {m.saveThis}
          </button>
        )}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title={m.dialogTitle}>
        <form action={action} className="flex flex-col gap-4">
          <p className="text-ink-muted">{m.intro}</p>
          <input type="hidden" name="query" value={currentQuery} />
          <Field id="view-name" label={m.name} required error={state.error}>
            <Input id="view-name" name="name" maxLength={60} placeholder={m.namePlaceholder} error={state.error} autoFocus />
          </Field>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="shared" className="h-5 w-5 accent-navy" />
            {m.share}
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>{pending ? messages.common.saving : m.save}</Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>{messages.common.cancel}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
