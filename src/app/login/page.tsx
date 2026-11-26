import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "./AuthShell";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log ind" };

export default function LoginPage() {
  return (
    <AuthShell title="Log ind">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
