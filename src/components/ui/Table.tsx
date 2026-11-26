import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

/** Table wrapper: scrolls on small screens, header stays visible while scrolling. */
export function Table({ children, caption, className }: { children: ReactNode; caption?: string; className?: string }) {
  return (
    <div className={cn("max-h-[70vh] overflow-auto rounded-card border border-line bg-white", className)}>
      <table className="w-full border-collapse text-left text-base">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...rest }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "sticky top-0 z-10 border-b border-line bg-white px-4 py-3 text-xs font-bold tracking-[0.08em] whitespace-nowrap text-ink-muted uppercase",
        className,
      )}
      {...rest}
    />
  );
}

export function Td({ className, ...rest }: ComponentProps<"td">) {
  return <td className={cn("border-b border-line px-4 py-3 align-middle", className)} {...rest} />;
}

export function Tr({ className, ...rest }: ComponentProps<"tr">) {
  return <tr className={cn("transition-colors hover:bg-row-hover", className)} {...rest} />;
}
