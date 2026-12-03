/**
 * npm run seed — carga los datos de prueba en Supabase (idempotente).
 *
 *   1. Valida el entorno, los datos y las fotos locales ANTES de tocar nada.
 *   2. Crea (o reutiliza por email) el anfitrión y el inquilino y fija su
 *      contraseña a la de .env.local. Comprueba su perfil y su rol.
 *   3. Upsert de las casas por ID fijo, como el anfitrión.
 *   4. Sube las fotos a house-photos/<house_id>/<n>.webp (upsert), borra las
 *      que sobren y sincroniza house_photos por (house_id, position).
 *
 * Permisos:
 *   - La clave secreta solo se usa para la API de administración de Auth
 *     (crear usuarios y fijar su contraseña) y para Storage (las políticas de
 *     subida del anfitrión son de T14). Solo se lee aquí, en un script de
 *     Node, nunca en código de la app.
 *   - Las tablas se escriben con la sesión del propio anfitrión, a través de
 *     RLS (H-01), igual que lo haría la app: el rol service_role no tiene
 *     privilegios sobre las tablas de public en este proyecto.
 *
 * No imprime secretos.
 */
import { readFile } from "node:fs/promises";

import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

import { SEED_GUEST, SEED_HOST, SEED_HOUSES, SEED_USERS } from "./data.mts";
import { photoFilePath } from "./files.mts";
import {
  MAX_PHOTO_BYTES,
  PHOTOS_BUCKET,
  SeedError,
  findExistingRoleConflict,
  parseSeedEnv,
  planHousePhotos,
  profileRowSchema,
  staleObjectPaths,
  toHouseRow,
  validateSeedData,
  type PhotoPlan,
  type SeedEnv,
  type SeedUser,
} from "./schema.mts";

type ErrorLike = { message: string } | null;

const CLIENT_OPTIONS = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

/** Aborta con un mensaje comprensible si una operación de Supabase falla. */
function check(error: ErrorLike, context: string): void {
  if (error) {
    throw new SeedError(`${context}: ${error.message}`);
  }
}

/** Lee y comprueba todas las fotos locales antes de conectar con Supabase. */
async function loadPhotos(): Promise<Map<string, Buffer>> {
  const photos = new Map<string, Buffer>();
  for (const file of SEED_HOUSES.flatMap((house) => house.photos)) {
    let content: Buffer;
    try {
      content = await readFile(photoFilePath(file));
    } catch {
      throw new SeedError(
        `No se encuentra la foto supabase/seed/photos/${file}. ` +
          "Genera las fotos con npm run seed:photos.",
      );
    }
    if (content.byteLength > MAX_PHOTO_BYTES) {
      throw new SeedError(
        `La foto ${file} pesa ${Math.round(content.byteLength / 1024)} KB ` +
          `(máximo ${MAX_PHOTO_BYTES / 1024} KB). Vuelve a optimizarla.`,
      );
    }
    photos.set(file, content);
  }
  return photos;
}

async function findUserByEmail(admin: SupabaseClient, email: string): Promise<User | null> {
  const perPage = 200;
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    check(error, "No se pudo listar los usuarios de Auth");
    const match = data.users.find(
      (user) => user.email?.toLowerCase() === email.toLowerCase(),
    );
    if (match) return match;
    if (data.users.length < perPage) return null;
  }
}

/**
 * Crea el usuario o, si ya existe, actualiza su contraseña y metadatos.
 * Después inicia sesión con él y comprueba su perfil.
 *
 * @returns un cliente con la sesión del usuario y su id.
 */
async function ensureUser(
  env: SeedEnv,
  admin: SupabaseClient,
  seedUser: SeedUser,
  password: string,
): Promise<{ client: SupabaseClient; userId: string }> {
  const metadata = { role: seedUser.role, full_name: seedUser.fullName };
  const existing = await findUserByEmail(admin, seedUser.email);

  if (existing) {
    // Antes de tocar nada: un usuario con otro rol no se reutiliza.
    const conflict = findExistingRoleConflict(existing.user_metadata, seedUser);
    if (conflict) {
      throw new SeedError(conflict);
    }
    const { error } = await admin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      user_metadata: metadata,
    });
    check(error, `No se pudo actualizar el usuario ${seedUser.email}`);
  } else {
    const { error } = await admin.auth.admin.createUser({
      email: seedUser.email,
      password,
      email_confirm: true,
      user_metadata: metadata,
    });
    check(error, `No se pudo crear el usuario ${seedUser.email}`);
  }

  const client = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    CLIENT_OPTIONS,
  );
  const { data: session, error: signInError } = await client.auth.signInWithPassword({
    email: seedUser.email,
    password,
  });
  check(signInError, `No se pudo iniciar sesión como ${seedUser.email}`);
  if (!session.user) {
    throw new SeedError(`Supabase no devolvió el usuario ${seedUser.email}`);
  }
  const userId = session.user.id;

  // El trigger handle_new_user crea el perfil; el rol no se puede cambiar.
  const { data, error } = await client
    .from("profiles")
    .select("role, full_name")
    .eq("id", userId)
    .maybeSingle();
  check(error, `No se pudo leer el perfil de ${seedUser.email}`);
  if (!data) {
    throw new SeedError(`El usuario ${seedUser.email} no tiene perfil en public.profiles.`);
  }
  const parsed = profileRowSchema.safeParse(data);
  if (!parsed.success) {
    throw new SeedError(`El perfil de ${seedUser.email} tiene un formato inesperado.`);
  }
  const profile = parsed.data;
  if (profile.role !== seedUser.role) {
    throw new SeedError(
      `El usuario ${seedUser.email} ya existe con rol "${profile.role}" ` +
        `y el seed necesita "${seedUser.role}". El rol no se puede cambiar: ` +
        "borra ese usuario en Supabase (Authentication → Users) y repite el seed.",
    );
  }
  if (profile.full_name !== seedUser.fullName) {
    const { error: updateError } = await client
      .from("profiles")
      .update({ full_name: seedUser.fullName })
      .eq("id", userId);
    check(updateError, `No se pudo actualizar el nombre de ${seedUser.email}`);
  }

  return { client, userId };
}

async function syncHousePhotos(
  admin: SupabaseClient,
  host: SupabaseClient,
  houseId: string,
  plans: readonly PhotoPlan[],
  files: ReadonlyMap<string, Buffer>,
): Promise<void> {
  const bucket = admin.storage.from(PHOTOS_BUCKET);

  for (const plan of plans) {
    const content = files.get(plan.file);
    if (!content) {
      throw new SeedError(`Foto no cargada: ${plan.file}`);
    }
    const { error } = await bucket.upload(plan.row.path, content, {
      contentType: "image/webp",
      cacheControl: "3600",
      upsert: true,
    });
    check(error, `No se pudo subir ${plan.file} a ${PHOTOS_BUCKET}/${plan.row.path}`);
  }

  const { data: listed, error: listError } = await bucket.list(houseId, { limit: 1000 });
  check(listError, `No se pudo listar ${PHOTOS_BUCKET}/${houseId}/`);
  const stale = staleObjectPaths(
    houseId,
    (listed ?? []).map((object) => object.name),
    plans,
  );
  if (stale.length > 0) {
    const { error } = await bucket.remove(stale);
    check(error, `No se pudieron borrar fotos sobrantes de ${houseId}`);
  }

  const { error: upsertError } = await host
    .from("house_photos")
    .upsert(
      plans.map((plan) => plan.row),
      { onConflict: "house_id,position" },
    );
  check(upsertError, `No se pudieron guardar las fotos de la casa ${houseId}`);

  const { error: deleteError } = await host
    .from("house_photos")
    .delete()
    .eq("house_id", houseId)
    .gte("position", plans.length);
  check(deleteError, `No se pudieron borrar filas sobrantes de house_photos (${houseId})`);
}

async function main(): Promise<void> {
  // 1. Todo lo que puede fallar en local, antes de conectar.
  const env = parseSeedEnv(process.env);
  validateSeedData({ users: SEED_USERS, houses: SEED_HOUSES });
  const files = await loadPhotos();

  const admin = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SECRET_KEY,
    CLIENT_OPTIONS,
  );

  // 2. Usuarios.
  const host = await ensureUser(env, admin, SEED_HOST, env.SEED_HOST_PASSWORD);
  console.info(`Usuario host listo: ${SEED_HOST.email}`);
  const guest = await ensureUser(env, admin, SEED_GUEST, env.SEED_GUEST_PASSWORD);
  console.info(`Usuario guest listo: ${SEED_GUEST.email}`);
  const { error: guestSignOutError } = await guest.client.auth.signOut();
  check(guestSignOutError, `No se pudo cerrar la sesión de ${SEED_GUEST.email}`);

  // 3. Casas (como el anfitrión: RLS exige host_id = auth.uid()).
  const { error: housesError } = await host.client
    .from("houses")
    .upsert(
      SEED_HOUSES.map((house) => toHouseRow(house, host.userId)),
      { onConflict: "id" },
    );
  check(housesError, "No se pudieron guardar las casas");
  console.info(`Casas guardadas: ${SEED_HOUSES.length}`);

  // 4. Fotos.
  let photoCount = 0;
  for (const house of SEED_HOUSES) {
    const plans = planHousePhotos(house);
    await syncHousePhotos(admin, host.client, house.id, plans, files);
    photoCount += plans.length;
    console.info(`  ${house.title}: ${plans.length} fotos`);
  }

  const { error: hostSignOutError } = await host.client.auth.signOut();
  check(hostSignOutError, `No se pudo cerrar la sesión de ${SEED_HOST.email}`);

  console.info(
    `Seed completado: ${SEED_USERS.length} usuarios, ${SEED_HOUSES.length} casas, ` +
      `${photoCount} fotos.`,
  );
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`ERROR en el seed: ${message}`);
  process.exitCode = 1;
}
