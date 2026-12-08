import type { Metadata } from "next";
import { AuthShell } from "../AuthShell";
import { NewPasswordForm } from "./NewPasswordForm";

export const metadata: Metadata = { title: "Ny adgangskode" };

export default function NewPasswordPage() {
  return (
    <AuthShell title="Vælg ny adgangskode">
      <NewPasswordForm />
    </AuthShell>
  );
}
