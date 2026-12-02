/**
 * Traducción de los errores al crear (y, más abajo, al cancelar) una reserva a
 * mensajes comprensibles (D-07). Al crear, los SQLSTATE los lanzan las
 * restricciones, triggers y políticas de `public.bookings`
 * (supabase/migrations/):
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

/**
 * Mensajes al cancelar una reserva (T09, C-01..C-04). Los SQLSTATE los lanza
 * `public.cancel_booking(booking_id)`:
 *
 *   28000 → sin sesión.
 *   P0002 → la reserva no existe.
 *   42501 → ni inquilino de la reserva ni anfitrión de la casa (C-01).
 *   55000 → ya cancelada, o la entrada no es posterior a hoy (C-02).
 */
export const CANCEL_MESSAGES = {
  signInRequired: "Inicia sesión con tu cuenta de inquilino para cancelar la reserva.",
  sessionExpired: "Tu sesión ha caducado. Vuelve a iniciar sesión para cancelar la reserva.",
  profileUnavailable: "No se pudo comprobar tu sesión. Recarga la página e inténtalo de nuevo.",
  onlyGuests: "Solo los inquilinos pueden cancelar reservas desde «Mis reservas».",
  notFound: "No hemos encontrado esa reserva entre las tuyas. Recarga la página para ver tus reservas.",
  forbidden:
    "No puedes cancelar esta reserva: solo la pueden cancelar quien la hizo o el anfitrión de la casa.",
  alreadyCancelled: "Esta reserva ya estaba cancelada. Recarga la página para ver su estado.",
  alreadyStarted:
    "Esta reserva ya no se puede cancelar: solo se cancelan las reservas cuya fecha de entrada es posterior a hoy.",
  generic: "No se pudo cancelar la reserva. Inténtalo de nuevo en unos minutos.",
} as const;

/** Mensajes comunes a cancelar como inquilino (T09) o como anfitrión (T10). */
export type CancelMessages = Readonly<
  Record<
    | "signInRequired"
    | "sessionExpired"
    | "profileUnavailable"
    | "notFound"
    | "forbidden"
    | "alreadyCancelled"
    | "alreadyStarted"
    | "generic",
    string
  >
>;

/** Mensajes al cancelar desde el panel del anfitrión (T10). */
export const HOST_CANCEL_MESSAGES = {
  signInRequired: "Inicia sesión con tu cuenta de anfitrión para cancelar la reserva.",
  sessionExpired: CANCEL_MESSAGES.sessionExpired,
  profileUnavailable: CANCEL_MESSAGES.profileUnavailable,
  onlyHosts:
    "Solo los anfitriones pueden cancelar reservas desde el panel del anfitrión. Si eres el inquilino, cancélala desde «Mis reservas».",
  notFound:
    "No hemos encontrado esa reserva entre las de tus casas. Recarga la página para ver tus reservas.",
  forbidden: CANCEL_MESSAGES.forbidden,
  alreadyCancelled: CANCEL_MESSAGES.alreadyCancelled,
  alreadyStarted: CANCEL_MESSAGES.alreadyStarted,
  generic: CANCEL_MESSAGES.generic,
} as const;

/**
 * Traduce el error de la base de datos al cancelar una reserva.
 * @param messages Textos del inquilino (por defecto) o del anfitrión.
 */
export function cancelErrorMessage(
  error: DbErrorLike,
  messages: CancelMessages = CANCEL_MESSAGES,
): string {
  const lower = (error.message ?? "").toLowerCase();

  switch (error.code) {
    case "28000":
      return messages.signInRequired;
    case "P0002":
      return messages.notFound;
    case "42501":
      return messages.forbidden;
    case "55000":
      if (lower.includes("ya está cancelada")) {
        return messages.alreadyCancelled;
      }
      if (lower.includes("posterior a hoy")) {
        return messages.alreadyStarted;
      }
      return messages.generic;
    // PostgREST: JWT caducado o no válido.
    case "PGRST301":
    case "PGRST303":
      return messages.sessionExpired;
    default:
      return messages.generic;
  }
}
