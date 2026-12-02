"use client";

type ErrorPageProps = Readonly<{
  error: unknown;
  retry: () => void;
}>;

/**
 * Error inesperado al renderizar una página (p. ej. no se pudo leer el perfil
 * en la base de datos). Muestra un mensaje comprensible y permite reintentar.
 */
export default function ErrorPage({ retry }: ErrorPageProps) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-4 px-6 py-16">
      <h1 className="text-2xl font-bold text-stone-900">Algo ha fallado</h1>
      <p className="text-stone-700">
        No hemos podido cargar esta página. Puede ser un problema temporal de conexión con el
        servidor.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
      >
        Reintentar
      </button>
    </main>
  );
}
