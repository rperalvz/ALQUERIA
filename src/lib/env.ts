import { z } from "zod";

/**
 * Variables de entorno públicas de Supabase.
 *
 * Solo se usan la URL del proyecto y la clave anónima (pública). La clave de
 * servicio nunca se lee en esta aplicación.
 */
export type SupabaseEnv = Readonly<{
  url: string;
  anonKey: string;
}>;

/** Entrada sin validar: lo que se lee de `process.env`. */
export type RawSupabaseEnv = Readonly<{
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
}>;

const supabaseEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string({ error: "falta la variable" })
    .trim()
    .min(1, { error: "falta la variable" })
    .pipe(
      z.url({
        protocol: /^https?$/,
        error: "debe ser una URL válida (http o https)",
      }),
    ),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string({ error: "falta la variable" })
    .trim()
    .min(1, { error: "falta la variable" }),
});

/** Error de configuración que nombra las variables problemáticas. */
export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

/**
 * Valida las variables de entorno de Supabase (función pura).
 *
 * @throws {EnvError} si falta alguna variable o no es válida. El mensaje
 * nombra cada variable afectada y explica cómo corregirlo.
 */
export function parseSupabaseEnv(raw: RawSupabaseEnv): SupabaseEnv {
  const result = supabaseEnvSchema.safeParse(raw);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new EnvError(
      `Configuración de Supabase inválida:\n${details}\n` +
        "Revisa .env.local (copia .env.example) o las variables de entorno del despliegue.",
    );
  }

  return {
    url: result.data.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: result.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

/**
 * Lee y valida el entorno de Supabase en el momento de la llamada (perezoso),
 * para que importar este módulo no falle en `next build` sin variables.
 *
 * Las variables `NEXT_PUBLIC_*` se referencian de forma literal para que
 * Next.js las inyecte en el bundle del navegador.
 */
export function getSupabaseEnv(): SupabaseEnv {
  return parseSupabaseEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}
