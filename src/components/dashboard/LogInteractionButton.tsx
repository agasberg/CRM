"use client";
import Link from "next/link";
import { NotebookPen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { InteractionDialog } from "@/components/customer-card/InteractionDialog";
import type { ContactLite } from "@/components/customer-card/types";
import { useMessages } from "@/i18n/client";
import { getLogContext } from "@/app/[lang]/(app)/i-dag/actions";

type Customer = { id: string; name: string; mine: boolean };
type Context = { id: string; name: string; contacts: ContactLite[]; plannedVisits: { id: string; planned_on: string }[] };

const fold = (s: string) => s.toLocaleLowerCase("da").normalize("NFKD").replace(/[̀-ͯ]/g, "");

/**
 * "Log interaktion" under the calendar on the front page: choose the customer, then
 * the same log dialog as on the customer card. The date is the day chosen in the
 * calendar (today when a future day is chosen).
 */
export function LogInteractionButton({ customers, date }: { customers: Customer[]; date: string }) {
  const m = useMessages();
  const t = m.today.logInteraction;
  const router = useRouter();
  const [step, setStep] = useState<"closed" | "choose" | "log">("closed");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState("");
  const [ctx, setCtx] = useState<Context | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ text: string; id: string; name: string } | null>(null);
  const [pending, start] = useTransition();

  const matches = useMemo(() => {
    const q = fold(query.trim());
    return q ? customers.filter((c) => fold(c.name).includes(q)) : customers;
  }, [customers, query]);
  const mine = matches.filter((c) => c.mine);
  const others = matches.filter((c) => !c.mine);
  // While searching, the first match is chosen, so Enter or "Videre" goes straight on.
  const ordered = [...mine, ...others];
  const selected = ordered.some((c) => c.id === chosen) ? chosen : query.trim() && ordered.length ? ordered[0].id : "";

  function open() {
    setStep("choose"); setQuery(""); setChosen(""); setError(null); setDone(null);
  }

  function next() {
    if (!selected) { setError(t.choose); return; }
    start(async () => {
      const res = await getLogContext(selected);
      if (!res.ok) { setError(res.message); return; }
      setCtx({ id: selected, name: res.name, contacts: res.contacts, plannedVisits: res.plannedVisits });
      setError(null);
      setStep("log");
    });
  }

  return (
    <>
      <Button icon={<NotebookPen size={18} aria-hidden />} onClick={open}>{t.button}</Button>
      {done && step === "closed" && (
        <Notice kind="success" className="mt-3 basis-full">
          {done.text} <Link href={`/kunder/${done.id}`} className="font-semibold underline">{t.openCard(done.name)}</Link>
        </Notice>
      )}

      {/* Closing the picker (also when it closes itself on "Videre") must not cancel the next step. */}
      <Dialog open={step === "choose"} onClose={() => setStep((s) => (s === "choose" ? "closed" : s))} title={t.title}>
        <form action={next} className="flex flex-col gap-4" noValidate>
          <p className="text-ink-muted">{t.intro}</p>
          {error && <Notice kind="error">{error}</Notice>}
          <Field id="li-search" label={t.search}>
            <Input id="li-search" type="search" value={query} autoFocus autoComplete="off"
              onChange={(e) => { setQuery(e.target.value); setError(null); }} />
          </Field>
          <Field id="li-org" label={t.customer} hint={matches.length ? t.matches(matches.length) : t.noMatch}>
            <select id="li-org" name="organization_id" size={8} value={selected} aria-describedby="li-org-hint"
              onChange={(e) => { setChosen(e.target.value); setError(null); }}
              onDoubleClick={() => selected && next()}
              className="w-full rounded-control border border-line bg-white p-1 text-base text-ink">
              {mine.length > 0 && (
                <optgroup label={m.today.newTask.myCustomers}>
                  {mine.map((c) => <option key={c.id} value={c.id} className="px-2 py-1">{c.name}</option>)}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label={mine.length > 0 ? m.today.newTask.otherCustomers : m.today.newTask.customers}>
                  {others.map((c) => <option key={c.id} value={c.id} className="px-2 py-1">{c.name}</option>)}
                </optgroup>
              )}
            </select>
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setStep("closed")}>{m.common.cancel}</Button>
            <Button type="submit" disabled={pending || !selected}>{pending ? t.loading : t.next}</Button>
          </div>
        </form>
      </Dialog>

      {ctx && (
        <InteractionDialog
          key={ctx.id}
          orgId={ctx.id}
          customerName={ctx.name}
          defaultDate={date}
          contacts={ctx.contacts}
          plannedVisits={ctx.plannedVisits}
          open={step === "log"}
          onClose={() => setStep((s) => (s === "log" ? "closed" : s))}
          onSaved={(text) => {
            setDone({ text, id: ctx.id, name: ctx.name });
            setStep("closed");
            router.refresh();
          }}
        />
      )}
    </>
  );
}
