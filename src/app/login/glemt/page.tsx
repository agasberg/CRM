import type { Metadata } from "next";
import { AuthShell } from "../AuthShell";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Glemt adgangskode" };

export default function ForgotPage() {
  return (
    <AuthShell title="Glemt adgangskode">
      <ForgotForm />
    </AuthShell>
  );
}
