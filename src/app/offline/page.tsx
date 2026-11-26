import { WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export const metadata = { title: "Ingen forbindelse" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-md rounded-card border border-line bg-white p-8 text-center">
        <BrandLogo className="mb-6" />
        <WifiOff size={40} aria-hidden className="mx-auto mb-4 text-navy" />
        <h1 className="mb-2 text-2xl">Ingen internetforbindelse</h1>
        <p>Systemet kræver forbindelse. Prøv igen, når du er online.</p>
      </div>
    </main>
  );
}
