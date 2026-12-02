/**
 * Límites de los campos de autenticación. En un módulo aparte (sin zod) para
 * que los formularios de cliente los usen sin cargar los esquemas.
 *
 * - full_name: 1–100 caracteres (CHECK profiles_full_name_length).
 * - contraseña: Supabase Auth no admite más de 72 caracteres.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const FULL_NAME_MAX_LENGTH = 100;
