/* eslint-disable @next/next/no-img-element */
import { appConfig } from "@/config/app";
import { cn } from "@/components/ui/cn";

/**
 * The app's logo. In v1 a text mark with the app name.
 * To switch to an SVG logo: put it in public/brand/ and set appConfig.logoSrc.
 */
export function BrandLogo({ onNavy = false, className }: { onNavy?: boolean; className?: string }) {
  if (appConfig.logoSrc) {
    return <img src={appConfig.logoSrc} alt={appConfig.appName} className={cn("h-8 w-auto", className)} />;
  }
  return (
    <span className={cn("inline-flex items-center gap-2 text-xl font-bold tracking-tight", onNavy ? "text-on-navy" : "text-navy", className)}>
      <span aria-hidden="true" className="block h-6 w-1.5 rounded-sm bg-accent" />
      {appConfig.appName}
    </span>
  );
}
