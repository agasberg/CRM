/* eslint-disable @next/next/no-img-element */
import { appConfig } from "@/config/app";
import { cn } from "@/components/ui/cn";

/**
 * The company logo followed by the app name ("CRM").
 * onNavy: the light logo for the dark-blue menu; otherwise the dark logo.
 * Without a logo file (see appConfig.logo) a small accent bar is shown instead.
 */
export function BrandLogo({ onNavy = false, className }: { onNavy?: boolean; className?: string }) {
  const src = onNavy ? appConfig.logo.onNavy : appConfig.logo.onLight;
  return (
    <span className={cn("inline-flex items-center gap-3 text-xl font-bold tracking-tight", onNavy ? "text-on-navy" : "text-navy", className)}>
      {src ? (
        <img src={src} alt={appConfig.logo.alt} width={56} height={32} className="h-8 w-auto" />
      ) : (
        <span aria-hidden="true" className="block h-6 w-1.5 rounded-sm bg-accent" />
      )}
      {src && <span aria-hidden="true" className={cn("h-6 w-px", onNavy ? "bg-on-navy/40" : "bg-line")} />}
      {appConfig.appName}
    </span>
  );
}
