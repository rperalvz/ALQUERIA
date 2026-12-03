/**
 * Validaciones y lógica pura del seed (sin red ni base de datos).
 *
 * Este módulo lo importan los scripts de CLI (`seed.mts`, `check.mts`) y los
 * tests. Se ejecuta con el type stripping de Node, así que solo usa sintaxis
 * de TypeScript borrable (sin enums ni parameter properties) e importa con
 * extensión.
 */
import { z } from "zod";

// -----------------------------------------------------------------------------
// Entorno
// -----------------------------------------------------------------------------

/** Error de configuración o de datos del seed, con un mensaje comprensible. */
export class SeedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeedError";
  }
}

const requiredVar = z
  .string({ error: "falta la variable" })
  .trim()
  .min(1, { error: "falta la variable" });

const supabaseUrl = requiredVar.pipe(
  z.url({
    protocol: /^https?$/,
    error: "debe ser una URL válida (http o https)",
  }),
);

/** Supabase exige al menos 6 caracteres por defecto. */
const seedPassword = requiredVar.pipe(
  z.string().min(6, { error: "debe tener al menos 6 caracteres" }),
);

const seedPasswords = {
  SEED_HOST_PASSWORD: seedPassword,
  SEED_GUEST_PASSWORD: seedPassword,
};

/**
 * Entorno de `npm run seed`: la clave secreta (solo scripts) para Auth admin y
 * Storage, y la pública para escribir las tablas con la sesión del anfitrión.
 */
export const seedEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: requiredVar,
  SUPABASE_SECRET_KEY: requiredVar.refine(
    (value) => !value.startsWith("sb_publishable_"),
    { error: "es la clave pública; usa la secreta (sb_secret_…)" },
  ),
  ...seedPasswords,
});

/** Entorno de `npm run seed:check`: solo la clave pública, como el catálogo. */
export const checkEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: requiredVar,
  ...seedPasswords,
});

export type SeedEnv = z.infer<typeof seedEnvSchema>;
export type CheckEnv = z.infer<typeof checkEnvSchema>;

/** Entrada sin validar: lo que se lee de `process.env`. */
export type RawEnv = Readonly<Record<string, string | undefined>>;

function parseEnv<T extends z.ZodType>(schema: T, raw: RawEnv): z.infer<T> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    // Solo se nombran las variables y el problema, nunca sus valores.
    const details = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new SeedError(
      `Configuración inválida:\n${details}\n` +
        "Revisa .env.local (copia .env.example y rellena los valores).",
    );
  }
  return result.data;
}

/** Valida el entorno del seed. @throws {SeedError} nombrando cada variable. */
export function parseSeedEnv(raw: RawEnv): SeedEnv {
  return parseEnv(seedEnvSchema, raw);
}

/** Valida el entorno de la verificación. @throws {SeedError} */
export function parseCheckEnv(raw: RawEnv): CheckEnv {
  return parseEnv(checkEnvSchema, raw);
}

// -----------------------------------------------------------------------------
// Datos del seed
// -----------------------------------------------------------------------------

export const MIN_HOUSES = 8;
export const MAX_HOUSES = 10;
export const MIN_PHOTOS = 2;
export const MAX_PHOTOS = 4;
/** Tamaño máximo de cada foto optimizada. */
export const MAX_PHOTO_BYTES = 200 * 1024;
export const PHOTOS_BUCKET = "house-photos";

/** Tiene como mucho dos decimales (columna numeric(10, 2)). */
function hasAtMostTwoDecimals(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-9;
}

const nonBlank = (max: number) =>
  z
    .string()
    .refine((value) => value.trim().length > 0, { error: "no puede estar vacío" })
    .refine((value) => value === value.trim(), {
      error: "sin espacios al principio ni al final",
    })
    .refine((value) => value.length <= max, {
      error: `como mucho ${max} caracteres`,
    });

export const seedUserSchema = z.object({
  email: z.email(),
  fullName: nonBlank(100), // profiles_full_name_length
  role: z.enum(["host", "guest"]),
});

export type SeedUser = z.infer<typeof seedUserSchema>;

/** Perfil leído de `public.profiles` (para comprobar el rol y el nombre). */
export const profileRowSchema = z.object({
  role: z.enum(["host", "guest"]),
  full_name: z.string(),
});

export type ProfileRow = z.infer<typeof profileRowSchema>;

/**
 * Mensaje si un usuario YA existente con el email del seed tiene otro rol, o
 * `null` si se puede reutilizar. Se comprueba ANTES de cambiarle la contraseña
 * y los metadatos. Usa `user_metadata.role` (lo único que ve la API de admin
 * sin privilegios sobre `public`); la comprobación definitiva sigue siendo la
 * de `public.profiles` tras iniciar sesión.
 */
export function findExistingRoleConflict(
  existingMetadata: Readonly<Record<string, unknown>> | null | undefined,
  seedUser: SeedUser,
): string | null {
  const existingRole = existingMetadata?.role;
  if (existingRole === seedUser.role) {
    return null;
  }
  const found = typeof existingRole === "string" ? `rol "${existingRole}"` : "un rol desconocido";
  return (
    `El usuario ${seedUser.email} ya existe con ${found} y el seed necesita "${seedUser.role}". ` +
    "No se ha modificado nada. El rol no se puede cambiar: borra ese usuario en Supabase " +
    "(Authentication → Users) y repite el seed."
  );
}

/** Nombre de archivo local de una foto: `<slug>-<n>.webp`. */
const photoFileName = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*-\d+\.webp$/, {
    error: "debe ser <slug>-<n>.webp en minúsculas",
  });

/**
 * Nombre optimizado de una foto original: `baztan-0.jpg` → `baztan-0.webp`.
 * Devuelve `null` si la extensión no es JPEG/PNG/WebP o el nombre no sigue
 * `<slug>-<n>` en minúsculas.
 */
export function optimizedPhotoName(inputFile: string): string | null {
  const match = /^([a-z0-9]+(?:-[a-z0-9]+)*-\d+)\.(?:jpe?g|png|webp)$/i.exec(inputFile);
  if (!match || match[1] !== match[1].toLowerCase()) return null;
  return `${match[1]}.webp`;
}

export const seedHouseSchema = z
  .object({
    id: z.uuid(),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: nonBlank(120),
    description: nonBlank(2000),
    province: nonBlank(60),
    // H-02 + numeric(10, 2)
    pricePerNight: z
      .number()
      .positive({ error: "el precio por noche debe ser mayor que 0 (H-02)" })
      .max(99_999_999.99)
      .refine(hasAtMostTwoDecimals, { error: "como mucho dos decimales" }),
    // H-02
    maxGuests: z
      .number()
      .int()
      .min(1, { error: "max_guests debe ser al menos 1 (H-02)" })
      .max(50),
    bedrooms: z
      .number()
      .int()
      .min(1, { error: "bedrooms debe ser al menos 1 (H-02)" })
      .max(50),
    petsAllowed: z.boolean(),
    hasPool: z.boolean(),
    hasWifi: z.boolean(),
    photos: z.array(photoFileName).min(MIN_PHOTOS).max(MAX_PHOTOS),
  })
  .refine((house) => house.bedrooms <= house.maxGuests, {
    error: "no puede tener más dormitorios que huéspedes",
    path: ["bedrooms"],
  });

export type SeedHouse = z.infer<typeof seedHouseSchema>;

const seedDataSchema = z
  .object({
    users: z.array(seedUserSchema),
    houses: z.array(seedHouseSchema).min(MIN_HOUSES).max(MAX_HOUSES),
  })
  .superRefine((data, ctx) => {
    const roles = data.users.map((user) => user.role).sort();
    if (roles.join(",") !== "guest,host") {
      ctx.addIssue({
        code: "custom",
        message: "debe haber exactamente un host y un guest",
        path: ["users"],
      });
    }
    const duplicates = (values: readonly string[]) =>
      values.filter((value, index) => values.indexOf(value) !== index);
    const checks: ReadonlyArray<[string, readonly string[]]> = [
      ["users (email)", data.users.map((user) => user.email.toLowerCase())],
      ["houses (id)", data.houses.map((house) => house.id)],
      ["houses (slug)", data.houses.map((house) => house.slug)],
      ["houses (photos)", data.houses.flatMap((house) => house.photos)],
    ];
    for (const [label, values] of checks) {
      for (const value of new Set(duplicates(values))) {
        ctx.addIssue({
          code: "custom",
          message: `${label}: valor repetido "${value}"`,
          path: [label],
        });
      }
    }
  });

export type SeedData = Readonly<{
  users: readonly SeedUser[];
  houses: readonly SeedHouse[];
}>;

/**
 * Valida los datos del seed: H-02, límites del esquema, 8–10 casas, 2–4
 * fotos por casa, un host y un guest, sin IDs, slugs ni fotos repetidos.
 *
 * @throws {SeedError} con la lista de problemas.
 */
export function validateSeedData(data: SeedData): SeedData {
  const result = seedDataSchema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new SeedError(`Datos del seed inválidos:\n${details}`);
  }
  return result.data;
}

// -----------------------------------------------------------------------------
// Filas y rutas
// -----------------------------------------------------------------------------

/** Ruta del objeto en el bucket: `<house_id>/<n>.webp` (n = position). */
export function photoStoragePath(houseId: string, position: number): string {
  return `${houseId}/${position}.webp`;
}

export type HouseRow = Readonly<{
  id: string;
  host_id: string;
  title: string;
  description: string;
  province: string;
  price_per_night: number;
  max_guests: number;
  bedrooms: number;
  pets_allowed: boolean;
  has_pool: boolean;
  has_wifi: boolean;
}>;

export type PhotoRow = Readonly<{
  house_id: string;
  path: string;
  position: number;
}>;

/** Fila de `houses` para el upsert (sin `created_at`: no se pisa). */
export function toHouseRow(house: SeedHouse, hostId: string): HouseRow {
  return {
    id: house.id,
    host_id: hostId,
    title: house.title,
    description: house.description,
    province: house.province,
    price_per_night: house.pricePerNight,
    max_guests: house.maxGuests,
    bedrooms: house.bedrooms,
    pets_allowed: house.petsAllowed,
    has_pool: house.hasPool,
    has_wifi: house.hasWifi,
  };
}

/** Una foto: archivo local de origen y su destino en Storage y en la tabla. */
export type PhotoPlan = Readonly<{
  file: string;
  row: PhotoRow;
}>;

/** Fotos de una casa en orden: position 0, 1, 2… */
export function planHousePhotos(house: SeedHouse): readonly PhotoPlan[] {
  return house.photos.map((file, position) => ({
    file,
    row: {
      house_id: house.id,
      path: photoStoragePath(house.id, position),
      position,
    },
  }));
}

/**
 * Objetos de la carpeta `<house_id>/` del bucket que ya no corresponden a
 * ninguna foto de la casa (p. ej. si se quitó una foto del seed).
 *
 * @param listedNames nombres devueltos por `storage.list(houseId)`.
 * @returns rutas completas a borrar.
 */
export function staleObjectPaths(
  houseId: string,
  listedNames: readonly string[],
  photos: readonly PhotoPlan[],
): string[] {
  const wanted = new Set(photos.map((photo) => photo.row.path));
  return listedNames
    .map((name) => `${houseId}/${name}`)
    .filter((path) => !wanted.has(path));
}
