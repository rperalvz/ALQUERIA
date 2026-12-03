import type { HouseDetailResult } from "@/lib/houses/queries";
import { buildPageTitle } from "@/lib/site";

/**
 * Título de pestaña de la ficha: el nombre de la casa; «Casa no encontrada»
 * si el id no existe o no es válido; «Casa» genérico si falla la lectura.
 * (El `metadata` de `not-found.tsx` no se aplica porque Next sirve la ficha
 * con el shell prerenderizado, así que el título se decide aquí.)
 */
export function houseTitle(result: HouseDetailResult): string {
  switch (result.status) {
    case "ok":
      return buildPageTitle(result.house.title);
    case "not_found":
      return buildPageTitle("Casa no encontrada");
    case "error":
      return buildPageTitle("Casa");
  }
}
