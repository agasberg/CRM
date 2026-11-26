import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

type Kind = "info" | "success" | "error";
const styles: Record<Kind, string> = {
  info: "bg-navy-tint text-navy",
  success: "bg-ok-bg text-ok",
  error: "bg-overdue-bg text-overdue",
};
const icons: Record<Kind, ReactNode> = {
  info: <Info size={20} aria-hidden />,
  success: <CheckCircle2 size={20} aria-hidden />,
  error: <AlertTriangle size={20} aria-hidden />,
};

export function Notice({ kind = "info", children, className }: { kind?: Kind; children: ReactNode; className?: string }) {
  return (
    <div role={kind === "error" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-control p-4 font-medium", styles[kind], className)}>
      <span className="mt-0.5 shrink-0">{icons[kind]}</span>
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-white p-8 text-center">
      <p className="text-lg font-semibold text-navy">{title}</p>
      {children && <div className="mt-1 text-ink-muted">{children}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
