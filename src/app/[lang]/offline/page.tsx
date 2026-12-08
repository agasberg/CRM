import { WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages()).auth.offline.metaTitle };
}

export default async function OfflinePage() {
  const m = (await getMessages()).auth.offline;
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-md rounded-card border border-line bg-white p-8 text-center">
        <BrandLogo className="mb-6" />
        <WifiOff size={40} aria-hidden className="mx-auto mb-4 text-navy" />
        <h1 className="mb-2 text-2xl">{m.title}</h1>
        <p>{m.text}</p>
      </div>
    </main>
  );
}
