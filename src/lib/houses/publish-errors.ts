import type { DbErrorLike } from "@/lib/bookings/errors";
import type { PublishField } from "@/lib/houses/publish-schema";

/**
 * Traducción de los errores al publicar una casa a mensajes comprensibles
 * (D-07). Los SQLSTATE los lanzan las restricciones y la política RLS de
 * `public.houses` (supabase/migrations/):
 *
 *   42501 → política RLS de INSERT/UPDATE (H-01): solo un host y a su nombre.
 *   23514 → CHECK de H-02 (`houses_price_per_night_positive`,
 *           `houses_max_guests_min_1`, `houses_bedrooms_min_1`) o de título y
 *           provincia no vacíos.
 *   22003 → desbordamiento de `numeric(10,2)` en el precio.
 */
export const PUBLISH_MESSAGES = {
  priceInvalid: "El precio por noche debe ser mayor que 0.",
  priceTooHigh: "El precio por noche es demasiado alto.",
  guestsInvalid: "El número máximo de huéspedes debe ser al menos 1.",
  bedroomsInvalid: "El número de dormitorios debe ser al menos 1.",
  titleInvalid: "Escribe el título de la casa.",
  provinceInvalid: "Elige una provincia de la lista.",
  invalidHouse: "Algún dato de la casa no es válido. Revisa el formulario.",
  forbidden: "No tienes permiso para publicar casas: solo pueden hacerlo las cuentas de anfitrión.",
  sessionExpired: "Tu sesión ha caducado. Vuelve a iniciar sesión para publicar la casa.",
  generic: "No se pudo publicar la casa. Inténtalo de nuevo en unos minutos.",
  profileUnavailable: "No se pudo comprobar tu sesión. Recarga la página e inténtalo de nuevo.",
  signInRequired: "Inicia sesión con una cuenta de anfitrión para publicar una casa.",
  onlyHosts: "Solo los anfitriones pueden publicar casas. Entra con una cuenta de anfitrión.",
  createdWithoutId:
    "Tu casa se ha publicado, pero no hemos podido abrir su ficha. Búscala en «Tus casas» del panel.",
} as const;

/**
 * Mensajes propios de editar una casa (T15). Los de campos concretos (precio,
 * huéspedes…) son los de `PUBLISH_MESSAGES`: las restricciones son las mismas.
 */
export const EDIT_MESSAGES = {
  forbidden: "No tienes permiso para editar esta casa: solo puede hacerlo su anfitrión.",
  sessionExpired: "Tu sesión ha caducado. Vuelve a iniciar sesión para guardar los cambios.",
  generic: "No se pudieron guardar los cambios. Inténtalo de nuevo en unos minutos.",
  signInRequired: "Inicia sesión con una cuenta de anfitrión para editar una casa.",
  onlyHosts: "Solo los anfitriones pueden editar sus casas. Entra con una cuenta de anfitrión.",
  houseNotFound: "No hemos encontrado esa casa entre las tuyas. Elige la casa desde «Tus casas».",
  profileUnavailable: "No se pudo comprobar tu sesión. Recarga la página e inténtalo de nuevo.",
  loadFailed:
    "No hemos podido cargar la casa. Recarga la página o inténtalo de nuevo en unos minutos.",
} as const;

/** Mensaje para el usuario y, si se puede atribuir, el campo afectado. */
export type PublishErrorResult = Readonly<{
  message: string;
  field?: PublishField;
}>;

const CHECK_FIELDS: ReadonlyArray<Readonly<{ constraint: string; field: PublishField; message: string }>> = [
  { constraint: "houses_price_per_night_positive", field: "pricePerNight", message: PUBLISH_MESSAGES.priceInvalid },
  { constraint: "houses_max_guests_min_1", field: "maxGuests", message: PUBLISH_MESSAGES.guestsInvalid },
  { constraint: "houses_bedrooms_min_1", field: "bedrooms", message: PUBLISH_MESSAGES.bedroomsInvalid },
  { constraint: "houses_title_not_blank", field: "title", message: PUBLISH_MESSAGES.titleInvalid },
  { constraint: "houses_province_not_blank", field: "province", message: PUBLISH_MESSAGES.provinceInvalid },
];

type OperationMessages = Readonly<{ forbidden: string; sessionExpired: string; generic: string }>;

/**
 * Traduce el error de la base de datos de un INSERT o UPDATE de `houses`. Las
 * restricciones (CHECK, numeric) son las mismas al publicar y al editar; solo
 * cambian los mensajes de permiso, sesión y genérico.
 */
function translateHouseError(error: DbErrorLike, messages: OperationMessages): PublishErrorResult {
  const message = (error.message ?? "").toLowerCase();

  switch (error.code) {
    case "42501":
      return { message: messages.forbidden };
    case "23514": {
      const check = CHECK_FIELDS.find(({ constraint }) => message.includes(constraint));
      return check === undefined
        ? { message: PUBLISH_MESSAGES.invalidHouse }
        : { field: check.field, message: check.message };
    }
    case "22003":
      return { field: "pricePerNight", message: PUBLISH_MESSAGES.priceTooHigh };
    // PostgREST: JWT caducado o no válido.
    case "PGRST301":
    case "PGRST303":
      return { message: messages.sessionExpired };
    default:
      return { message: messages.generic };
  }
}

/** Traduce el error de la base de datos al insertar una casa. */
export function publishErrorMessage(error: DbErrorLike): PublishErrorResult {
  return translateHouseError(error, PUBLISH_MESSAGES);
}

/** Traduce el error de la base de datos al actualizar una casa (T15). */
export function editErrorMessage(error: DbErrorLike): PublishErrorResult {
  return translateHouseError(error, EDIT_MESSAGES);
}
