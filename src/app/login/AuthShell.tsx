import type { ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-card border border-line bg-white p-8">
        <BrandLogo className="mb-8" />
        <h1 className="text-2xl">{title}</h1>
        <span aria-hidden="true" className="mt-3 mb-6 block h-[var(--accent-bar-height)] w-[var(--accent-bar-width)] bg-navy" />
        {children}
      </div>
    </main>
  );
}
