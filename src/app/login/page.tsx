import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { SIGN_UP_PATH, resolvePostLoginPath, safeRedirectPath } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/current-user";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Entrar"),
};

type LoginPageProps = Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

/** Lee la sesión y `?next=`: va dentro de un Suspense. */
async function LoginSection({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeRedirectPath(params.next) ?? "";

  const user = await getCurrentUser();
  if (user) {
    // Ya tiene sesión: directo a la página pedida o a su panel.
    redirect(resolvePostLoginPath(next, user.role));
  }

  return <LoginForm next={next} />;
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <AuthCard
      title="Entrar"
      footer={
        <>
          ¿No tienes cuenta?{" "}
          <Link href={SIGN_UP_PATH} className="font-medium text-emerald-800 underline">
            Regístrate
          </Link>
        </>
      }
    >
      <Suspense fallback={<p className="text-sm text-stone-500">Cargando…</p>}>
        <LoginSection searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
