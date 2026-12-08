"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { useMessages } from "@/i18n/client";
import { navItems } from "./navigation";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Vertical navigation in the navy sidebar (desktop). */
export function SidebarNav({ isAdmin = false }: { isAdmin?: boolean }) {
  return <SidebarNavList pathname={usePathname()} isAdmin={isAdmin} />;
}

/** Same list without the current page highlighted (shown while the page loads). */
export function SidebarNavList({ pathname, isAdmin = false }: { pathname: string; isAdmin?: boolean }) {
  const m = useMessages().common.nav;
  const items = navItems.filter((i) => isAdmin || !("adminOnly" in i && i.adminOnly));
  return (
    <nav aria-label={m.mainMenu} className="flex flex-col gap-1">
      {items.map(({ href, key, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-control px-3 font-medium text-on-navy-muted transition-colors hover:bg-navy-deep hover:text-on-navy",
              active && "bg-navy-deep text-on-navy",
            )}
          >
            <Icon size={20} aria-hidden />
            {m[key]}
          </Link>
        );
      })}
    </nav>
  );
}

/** Bottom tab bar on phones: big touch targets. */
export function MobileNav() {
  return <MobileNavList pathname={usePathname()} />;
}

export function MobileNavList({ pathname }: { pathname: string }) {
  const m = useMessages().common.nav;
  const items = navItems.filter((i) => !("adminOnly" in i && i.adminOnly) && !("desktopOnly" in i && i.desktopOnly));
  return (
    <nav aria-label={m.mainMenu} className="on-navy fixed inset-x-0 bottom-0 z-30 flex border-t border-navy-deep bg-navy pb-[env(safe-area-inset-bottom)] lg:hidden">
      {items.map(({ href, key, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-on-navy-muted",
              active && "bg-navy-deep text-on-navy",
            )}
          >
            <Icon size={22} aria-hidden />
            {m[key]}
          </Link>
        );
      })}
    </nav>
  );
}
