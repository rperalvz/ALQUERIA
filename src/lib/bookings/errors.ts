/**
 * Traducción de los errores al crear una reserva a mensajes comprensibles
 * (D-07). Los SQLSTATE los lanzan las restricciones, triggers y políticas de
 * `public.bookings` (supabase/migrations/):
 *
 *   23P01 → bookings_no_overlap (R-01): fechas ya reservadas.
 *   23514 → CHECK bookings_check_out_after_check_in (R-02), trigger
 *           bookings_10_check_in_not_past (R-02) o
 *           bookings_20_guests_within_capacity (R-03).
 *   42501 → política RLS de INSERT (R-05, R-06).
 *   23503 → la casa no existe (trigger o FK).
 *
 * Se usa una forma mínima del error de PostgREST para poder testearlo sin
 * depender de las clases de la librería.
 */
export type DbErrorLike = Readonly<{
  code?: string | undefined;
  message?: string | undefined;
}>;

export type BookingField = "checkIn" | "checkOut" | "guests";

export const BOOKING_MESSAGES = {
  overlap:
    "Esas fechas ya no están disponibles: hay otra reserva confirmada que se solapa con ellas. Elige otras fechas.",
  checkOutAfterCheckIn: "La fecha de salida debe ser posterior a la de entrada.",
  checkInPast: "La fecha de entrada no puede ser anterior a hoy.",
  guestsOutOfRange: "El número de huéspedes no cabe en esta casa.",
  invalidStay: "Las fechas o el número de huéspedes no son válidos. Revísalos.",
  forbidden:
    "No tienes permiso para reservar esta casa: solo los inquilinos pueden reservar, y nunca una casa propia.",
  houseNotFound: "Esta casa ya no existe o no se puede reservar.",
  sessionExpired: "Tu sesión ha caducado. Vuelve a iniciar sesión para reservar.",
  generic: "No se pudo completar la reserva. Inténtalo de nuevo en unos minutos.",
  houseLoadFailed: "No se pudieron comprobar los datos de la casa. Inténtalo de nuevo en unos minutos.",
  profileUnavailable: "No se pudo comprobar tu sesión. Recarga la página e inténtalo de nuevo.",
  signInRequired: "Inicia sesión con una cuenta de inquilino para reservar.",
  hostCannotBook: "Los anfitriones no pueden hacer reservas. Entra con una cuenta de inquilino.",
  ownHouse: "No puedes reservar una casa que es tuya.",
  createdWithoutSummary:
    "Tu reserva se ha creado, pero no hemos podido mostrar el resumen. Consúltala en «Mis reservas».",
} as const;

/** Mensaje para el usuario y, si se puede atribuir, el campo afectado. */
export type BookingErrorResult = Readonly<{
  message: string;
  field?: BookingField;
}>;

const GUESTS_RANGE = /entre 1 y (\d+)/i;

function capacityError(message: string): BookingErrorResult {
  const max = GUESTS_RANGE.exec(message)?.[1];
  return {
    field: "guests",
    message:
      max === undefined
        ? BOOKING_MESSAGES.guestsOutOfRange
        : `El número de huéspedes debe estar entre 1 y ${max} para esta casa.`,
  };
}

/** Traduce el error de la base de datos al insertar una reserva. */
export function bookingErrorMessage(error: DbErrorLike): BookingErrorResult {
  const message = error.message ?? "";
  const lower = message.toLowerCase();

  switch (error.code) {
    case "23P01":
      return { message: BOOKING_MESSAGES.overlap };
    case "23514":
      if (lower.includes("bookings_check_out_after_check_in")) {
        return { field: "checkOut", message: BOOKING_MESSAGES.checkOutAfterCheckIn };
      }
      if (lower.includes("anterior a hoy")) {
        return { field: "checkIn", message: BOOKING_MESSAGES.checkInPast };
      }
      if (lower.includes("huéspedes") || lower.includes("bookings_guests_min_1")) {
        return capacityError(message);
      }
      return { message: BOOKING_MESSAGES.invalidStay };
    case "42501":
      return { message: BOOKING_MESSAGES.forbidden };
    case "23503":
      return { message: BOOKING_MESSAGES.houseNotFound };
    // PostgREST: JWT caducado o no válido.
    case "PGRST301":
    case "PGRST303":
      return { message: BOOKING_MESSAGES.sessionExpired };
    default:
      return { message: BOOKING_MESSAGES.generic };
  }
}
