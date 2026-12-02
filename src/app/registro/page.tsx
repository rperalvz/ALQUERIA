import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/signup-form";
import { LOGIN_PATH, homePathForRole } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/current-user";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Crear cuenta"),
};

/** Lee la sesión: va dentro de un Suspense. */
async function SignUpSection() {
  const user = await getCurrentUser();
  if (user) {
    redirect(homePathForRole(user.role));
  }
  return <SignUpForm />;
}

export default function SignUpPage() {
  return (
    <AuthCard
      title="Crear cuenta"
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link href={LOGIN_PATH} className="font-medium text-emerald-800 underline">
            Entra
          </Link>
        </>
      }
    >
      <Suspense fallback={<p className="text-sm text-stone-500">Cargando…</p>}>
        <SignUpSection />
      </Suspense>
    </AuthCard>
  );
}
