import Link from "next/link";

/** 404 de la ficha: id con formato inválido o casa inexistente. */
export default function HouseNotFound() {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-stone-200 bg-white p-6">
      <h1 className="text-2xl font-bold text-stone-900">Casa no encontrada</h1>
      <p className="text-stone-700">
        La casa que buscas no existe o ya no está disponible. Puede que el enlace sea incorrecto.
      </p>
      <Link href="/" className="font-medium text-emerald-800 hover:underline">
        Ver todas las casas
      </Link>
    </div>
  );
}
