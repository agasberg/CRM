import { Suspense } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { MobileNav, MobileNavList, SidebarNavList } from "@/components/layout/SidebarNav";
import { SidebarNavForUser } from "@/components/layout/SidebarNavForUser";
import { UserMenu } from "@/components/layout/UserMenu";
import { getMessages } from "@/i18n/server";

/**
 * Layout for all logged-in pages: navy sidebar on desktop, bottom bar on phones.
 * Login is checked in src/proxy.ts and again by every data query (RLS).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await getMessages();
  return (
    <div className="min-h-dvh lg:flex">
      <a href="#indhold" className="skip-link">
        {m.common.nav.skipToContent}
      </a>

      <aside className="on-navy hidden w-64 shrink-0 flex-col gap-8 bg-navy p-5 lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <BrandLogo onNavy />
        <Suspense fallback={<SidebarNavList pathname="" />}>
          <SidebarNavForUser />
        </Suspense>
        <div className="mt-auto">
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>

      <header className="on-navy sticky top-0 z-20 flex items-center justify-between bg-navy px-4 py-3 lg:hidden">
        <BrandLogo onNavy />
        <Suspense fallback={null}>
          <UserMenu compact />
        </Suspense>
      </header>

      <main id="indhold" className="min-w-0 flex-1 px-4 pt-6 pb-24 md:px-8 lg:pt-10 lg:pb-12">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>

      <Suspense fallback={<MobileNavList pathname="" />}>
        <MobileNav />
      </Suspense>
    </div>
  );
}
