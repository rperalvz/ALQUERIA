import { cache } from "react";

import { fetchHouseDetail } from "@/lib/houses/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * Casa de la ficha, memoizada por petición: `generateMetadata` y la página la
 * piden a la vez y solo se hace una consulta. Lee cookies (cliente de
 * Supabase), así que debe usarse dentro de un `<Suspense>`.
 */
export const loadHouse = cache(async (id: string) => fetchHouseDetail(await createClient(), id));
