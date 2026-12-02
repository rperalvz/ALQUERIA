import type { ReactNode } from "react";

type AuthCardProps = Readonly<{
  title: string;
  children: ReactNode;
  footer: ReactNode;
}>;

/** Marco común de las páginas de entrar y registrarse. */
export function AuthCard({ title, children, footer }: AuthCardProps) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-emerald-800">{title}</h1>
      <div className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">{children}</div>
      <p className="text-center text-sm text-stone-600">{footer}</p>
    </main>
  );
}
