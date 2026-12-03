import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/signup-form";
import { LOGIN_PATH, resolvePostLoginPath, safeRedirectPath } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/current-user";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Crear cuenta"),
};

type SignUpPageProps = Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

/** Lee la sesión y `?next=`: va dentro de un Suspense. */
async function SignUpSection({ searchParams }: SignUpPageProps) {
  const params = await searchParams;
  const next = safeRedirectPath(params.next) ?? "";

  const user = await getCurrentUser();
  if (user) {
    // Ya tiene sesión: a la página pedida o a su panel.
    redirect(resolvePostLoginPath(next, user.role));
  }
  return <SignUpForm next={next} />;
}

export default function SignUpPage({ searchParams }: SignUpPageProps) {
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
        <SignUpSection searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
