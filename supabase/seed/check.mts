/**
 * npm run seed:check — verifica el seed en Supabase como lo vería la app.
 *
 *   - Con la clave PÚBLICA (anon), como el catálogo: lee las casas del seed y
 *     sus fotos, y comprueba que no faltan ni sobran filas.
 *   - Descarga la URL pública de cada foto: 200, image/webp y < 200 KB.
 *   - El anfitrión y el inquilino inician sesión con las contraseñas de
 *     .env.local y su perfil tiene el rol y el nombre correctos.
 *
 * No usa la clave secreta ni escribe nada. No imprime secretos.
 * Sale con código 1 si alguna comprobación falla.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { SEED_GUEST, SEED_HOST, SEED_HOUSES } from "./data.mts";
import {
  PHOTOS_BUCKET,
  SeedError,
  parseCheckEnv,
  profileRowSchema,
  type CheckEnv,
  type SeedUser,
} from "./schema.mts";
import {
  catalogRowsSchema,
  findCatalogProblems,
  findForeignHouseIds,
  findPhotoResponseProblem,
} from "./verify.mts";

const problems: string[] = [];

function report(label: string, found: readonly string[]): void {
  if (found.length === 0) {
    console.info(`OK    ${label}`);
    return;
  }
  console.error(`FALLO ${label}`);
  for (const problem of found) {
    console.error(`      - ${problem}`);
  }
  problems.push(...found);
}

function anonClient(env: CheckEnv): SupabaseClient {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Inicia sesión y comprueba el perfil propio. Devuelve el id del usuario. */
async function checkUser(
  env: CheckEnv,
  seedUser: SeedUser,
  password: string,
): Promise<string | null> {
  const label = `${seedUser.role} ${seedUser.email}: inicia sesión y tiene rol "${seedUser.role}"`;
  const client = anonClient(env);
  const { data, error } = await client.auth.signInWithPassword({
    email: seedUser.email,
    password,
  });
  if (error || !data.user) {
    report(label, [`No puede iniciar sesión: ${error?.message ?? "sin usuario"}`]);
    return null;
  }

  const userId = data.user.id;
  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("role, full_name")
    .eq("id", userId)
    .maybeSingle();
  const found: string[] = [];
  if (profileError) {
    found.push(`No se pudo leer su perfil: ${profileError.message}`);
  } else {
    const parsed = profileRowSchema.safeParse(profile);
    if (!parsed.success) {
      found.push("No tiene perfil o su formato es inesperado.");
    } else {
      if (parsed.data.role !== seedUser.role) {
        found.push(`Rol "${parsed.data.role}" (se esperaba "${seedUser.role}").`);
      }
      if (parsed.data.full_name !== seedUser.fullName) {
        found.push(`Nombre "${parsed.data.full_name}" (se esperaba "${seedUser.fullName}").`);
      }
    }
  }

  const { error: signOutError } = await client.auth.signOut();
  if (signOutError) {
    found.push(`No se pudo cerrar la sesión: ${signOutError.message}`);
  }
  report(label, found);
  return userId;
}

async function checkCatalog(env: CheckEnv, hostId: string): Promise<string[]> {
  const client = anonClient(env);
  const { data, error } = await client
    .from("houses")
    .select("id, host_id, house_photos(path, position)")
    .in(
      "id",
      SEED_HOUSES.map((house) => house.id),
    );
  if (error) {
    report("catálogo (anon): casas y fotos", [`No se pudo leer: ${error.message}`]);
    return [];
  }
  const parsed = catalogRowsSchema.safeParse(data);
  if (!parsed.success) {
    report("catálogo (anon): casas y fotos", ["Respuesta con un formato inesperado."]);
    return [];
  }
  const rows = parsed.data;
  const photoCount = rows.reduce((total, row) => total + row.house_photos.length, 0);
  report(
    `catálogo (anon): ${rows.length} casas y ${photoCount} fotos, sin duplicados`,
    findCatalogProblems(SEED_HOUSES, rows, hostId),
  );
  return rows.flatMap((row) => row.house_photos.map((photo) => photo.path));
}

/**
 * Avisa (sin fallar) de casas del catálogo que no son del seed: el seed no
 * borra casas y la app permite publicarlas, así que es lo esperable tras
 * probar la app.
 */
async function noteForeignHouses(env: CheckEnv): Promise<void> {
  const { data, error } = await anonClient(env).from("houses").select("id").limit(1000);
  if (error) {
    console.info(`AVISO no se pudo comprobar si hay casas ajenas al seed: ${error.message}`);
    return;
  }
  const foreign = findForeignHouseIds(
    SEED_HOUSES,
    data.map((row) => String(row.id)),
  );
  if (foreign.length > 0) {
    console.info(
      `AVISO ${foreign.length} casa(s) del catálogo no son del seed (publicadas desde la app): ` +
        "no es un fallo, el seed no las toca.",
    );
  }
}

async function checkPhotoUrls(env: CheckEnv, paths: readonly string[]): Promise<void> {
  const bucket = anonClient(env).storage.from(PHOTOS_BUCKET);
  const found: string[] = [];
  for (const path of paths) {
    const url = bucket.getPublicUrl(path).data.publicUrl;
    try {
      const response = await fetch(url);
      const body = await response.arrayBuffer();
      const problem = findPhotoResponseProblem(path, {
        status: response.status,
        contentType: response.headers.get("content-type"),
        bytes: body.byteLength,
      });
      if (problem) found.push(problem);
    } catch (error) {
      found.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  report(`URLs públicas de ${paths.length} fotos: 200, image/webp, < 200 KB`, found);
}

async function main(): Promise<void> {
  const env = parseCheckEnv(process.env);

  const hostId = await checkUser(env, SEED_HOST, env.SEED_HOST_PASSWORD);
  await checkUser(env, SEED_GUEST, env.SEED_GUEST_PASSWORD);
  if (!hostId) {
    throw new SeedError("Sin el anfitrión de prueba no se puede verificar el catálogo.");
  }

  const paths = await checkCatalog(env, hostId);
  await noteForeignHouses(env);
  if (paths.length > 0) {
    await checkPhotoUrls(env, paths);
  }

  if (problems.length > 0) {
    throw new SeedError(`${problems.length} comprobaciones fallidas.`);
  }
  console.info("Verificación del seed superada.");
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`ERROR en seed:check: ${message}`);
  process.exitCode = 1;
}
