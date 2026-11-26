import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "../AuthShell";
import { TwoFactorForm } from "./TwoFactorForm";

export const metadata: Metadata = { title: "Totrinsbekræftelse" };

export default function TwoFactorPage() {
  return (
    <AuthShell title="Totrinsbekræftelse">
      <Suspense fallback={null}>
        <TwoFactorForm />
      </Suspense>
    </AuthShell>
  );
}
