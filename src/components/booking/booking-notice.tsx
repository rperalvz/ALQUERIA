import Link from "next/link";

import { loginPathFor, signUpPathFor } from "@/lib/auth/access";
import type { BookingAccess } from "@/lib/bookings/access";

type BookingNoticeProps = Readonly<{
  access: Exclude<BookingAccess, "allowed">;
  houseId: string;
}>;

/** Aviso para quien no puede reservar (visitante, anfitrión o dueño de la casa). */
export function BookingNotice({ access, houseId }: BookingNoticeProps) {
  if (access === "anonymous") {
    return (
      <p className="text-stone-700">
        Para reservar esta casa,{" "}
        <Link href={loginPathFor(`/casas/${houseId}`)} className="font-medium text-emerald-800 underline">
          inicia sesión
        </Link>{" "}
        con tu cuenta de inquilino o{" "}
        <Link href={signUpPathFor(`/casas/${houseId}`)} className="font-medium text-emerald-800 underline">
          crea una cuenta
        </Link>
        .
      </p>
    );
  }
  return (
    <p role="status" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
      {access === "own-house"
        ? "Esta casa es tuya: no puedes reservar tus propias casas."
        : "Los anfitriones no pueden hacer reservas. Para reservar, entra con una cuenta de inquilino."}
    </p>
  );
}
