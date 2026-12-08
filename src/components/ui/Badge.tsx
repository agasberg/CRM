"use client";
import { AlertTriangle, CalendarClock, CheckCircle2, CircleDashed, CircleSlash, Clock, MinusCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { useMessages } from "@/i18n/client";
import type { VisitState } from "@/i18n/da/labels";
import type { Database } from "@/lib/supabase/database.types";

type Tone = "overdue" | "soon" | "ok" | "neutral" | "navy" | "navyTint";

const tones: Record<Tone, string> = {
  overdue: "bg-overdue-bg text-overdue",
  soon: "bg-soon-bg text-soon",
  ok: "bg-ok-bg text-ok",
  neutral: "bg-neutral-bg text-neutral",
  navy: "bg-navy text-on-navy",
  navyTint: "bg-navy-tint text-navy",
};

export function Badge({ tone = "neutral", icon, children, className }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

type CustomerClass = Database["public"]["Enums"]["customer_class"];
const classTone: Record<CustomerClass, Tone> = { A: "navy", B: "navyTint", C: "neutral" };

/** Customer class A/B/C. The letter itself carries the meaning, so colour is extra. */
export function ClassBadge({ value }: { value: CustomerClass }) {
  const m = useMessages();
  return (
    <span
      className={cn(
        "inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold",
        tones[classTone[value]],
      )}
      title={m.common.classTitle(value)}
    >
      <span className="sr-only">{m.common.classSr}</span>
      {m.labels.customerClass[value]}
    </span>
  );
}

type OrgStatus = Database["public"]["Enums"]["organization_status"];
const statusTone: Record<OrgStatus, Tone> = { active: "ok", prospect: "navyTint", inactive: "neutral" };

export function OrganizationStatusBadge({ value }: { value: OrgStatus }) {
  const m = useMessages();
  return <Badge tone={statusTone[value]}>{m.labels.organizationStatus[value]}</Badge>;
}

const visitTone: Record<VisitState, Tone> = {
  never_visited: "overdue",
  overdue: "overdue",
  due_soon: "soon",
  ok: "ok",
  none: "neutral",
  exempt: "neutral",
};

const iconProps = { size: 16, "aria-hidden": true, strokeWidth: 2.25 } as const;
const visitIcon: Record<VisitState, ReactNode> = {
  never_visited: <CircleDashed {...iconProps} />,
  overdue: <AlertTriangle {...iconProps} />,
  due_soon: <Clock {...iconProps} />,
  ok: <CheckCircle2 {...iconProps} />,
  none: <MinusCircle {...iconProps} />,
  exempt: <CircleSlash {...iconProps} />,
};

/** Visit status: always icon + text, never colour alone. */
export function VisitStateBadge({ state, planned, plannedLate }: { state: VisitState; planned?: boolean; plannedLate?: boolean }) {
  const m = useMessages();
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={visitTone[state]} icon={visitIcon[state]}>
        {m.labels.visitState[state]}
      </Badge>
      {planned && (
        <Badge tone="navyTint" icon={<CalendarClock {...iconProps} />}>
          {m.common.planned}
        </Badge>
      )}
      {plannedLate && (
        <Badge tone="soon" icon={<AlertTriangle {...iconProps} />}>
          {m.common.plannedLate}
        </Badge>
      )}
    </span>
  );
}
