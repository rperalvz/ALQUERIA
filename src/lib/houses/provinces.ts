/**
 * Lista cerrada de provincias donde se puede publicar una casa (T11): las 50
 * provincias más Ceuta y Melilla, ordenadas con `localeCompare("es")`.
 *
 * Criterio de los nombres: el oficial de uso habitual, en su lengua cuando la
 * tiene propia (Girona, Lleida, Ourense, A Coruña, Illes Balears, Bizkaia,
 * Gipuzkoa, Araba/Álava) y en castellano en el resto. Los nueve del seed
 * (`supabase/seed/data.mts`) están con su nombre exacto, para que el filtro del
 * catálogo no duplique provincias.
 *
 * Es solo de la aplicación (la base de datos solo exige que no esté vacía).
 */
export const PROVINCES = [
  "A Coruña",
  "Albacete",
  "Alicante",
  "Almería",
  "Araba/Álava",
  "Asturias",
  "Ávila",
  "Badajoz",
  "Barcelona",
  "Bizkaia",
  "Burgos",
  "Cáceres",
  "Cádiz",
  "Cantabria",
  "Castellón",
  "Ceuta",
  "Ciudad Real",
  "Córdoba",
  "Cuenca",
  "Gipuzkoa",
  "Girona",
  "Granada",
  "Guadalajara",
  "Huelva",
  "Huesca",
  "Illes Balears",
  "Jaén",
  "La Rioja",
  "Las Palmas",
  "León",
  "Lleida",
  "Lugo",
  "Madrid",
  "Málaga",
  "Melilla",
  "Murcia",
  "Navarra",
  "Ourense",
  "Palencia",
  "Pontevedra",
  "Salamanca",
  "Santa Cruz de Tenerife",
  "Segovia",
  "Sevilla",
  "Soria",
  "Tarragona",
  "Teruel",
  "Toledo",
  "Valencia",
  "Valladolid",
  "Zamora",
  "Zaragoza",
] as const;

export type Province = (typeof PROVINCES)[number];

/** `true` si el texto es exactamente una de las provincias de la lista. */
export function isProvince(value: unknown): value is Province {
  return typeof value === "string" && (PROVINCES as readonly string[]).includes(value);
}
