import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-4xl font-bold tracking-tight text-emerald-800 sm:text-5xl">
        {SITE_NAME}
      </h1>
      <p className="text-lg text-stone-600">{SITE_DESCRIPTION}</p>
    </main>
  );
}
