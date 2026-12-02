export const SITE_NAME = "Casas rurales";

export const SITE_DESCRIPTION =
  "Reserva casas rurales para tu próxima escapada.";

/**
 * Construye el título de una página añadiendo el nombre del sitio.
 * Sin título (o con uno vacío) devuelve solo el nombre del sitio.
 */
export function buildPageTitle(title?: string): string {
  const trimmed = title?.trim();
  return trimmed ? `${trimmed} | ${SITE_NAME}` : SITE_NAME;
}
