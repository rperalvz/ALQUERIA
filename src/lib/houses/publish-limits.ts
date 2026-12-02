/**
 * Límites del formulario de publicar casa (T11). En un módulo aparte (sin zod)
 * para que el formulario de cliente los use sin cargar el esquema.
 *
 * Son solo de la aplicación: la base de datos exige únicamente H-02
 * (`price_per_night > 0`, `max_guests >= 1`, `bedrooms >= 1`) y que el título
 * y la provincia no estén vacíos.
 *
 *   - Título: 100 caracteres, lo que cabe en una tarjeta y en el `<title>`.
 *   - Descripción: 2000 caracteres, unas 300 palabras (de sobra para una ficha).
 *   - Precio: hasta 10 000 €/noche. Es muy por encima de cualquier casa rural
 *     real (frena errores de tecleo como 1500000) y deja margen a la columna
 *     `numeric(10,2)` y al total de una reserva (90 noches), que cabe en
 *     `numeric(12,2)`.
 *   - Huéspedes: 50, una masía o albergue grande. Más suele ser un error.
 *   - Dormitorios: 30, por la misma razón.
 */
export const HOUSE_TITLE_MAX_LENGTH = 100;
export const HOUSE_DESCRIPTION_MAX_LENGTH = 2000;
export const HOUSE_PRICE_MAX = 10_000;
export const HOUSE_MAX_GUESTS_MAX = 50;
export const HOUSE_BEDROOMS_MAX = 30;
