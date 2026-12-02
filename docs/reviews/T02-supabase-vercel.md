# T02 — Supabase + primer despliegue en Vercel

## Iteración 1 — PASS (código; despliegue pendiente)

```
VEREDICTO: PASS
Tarea: T02 — Supabase: clientes con `@supabase/ssr`, `.env.example` y primer despliegue en Vercel (iteración 1, solo código)
Checks: lint ✔ typecheck ✔ test ✔ (17/17) build ✔
- Desde limpio (sin `.next`, `next-env.d.ts` ni `tsconfig.tsbuildinfo`) y sin `.env.local`: los 4 checks en verde, sin warnings. `eslint --max-warnings=0` pasa.
- Con `NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy` exportadas solo en el comando: los 4 checks en verde. `/` sigue estática (○) y aparece `ƒ Proxy (Middleware)`.
Reglas verificadas: D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-06 ✔ D-07 ✔ D-08 ✔ (D-05 no aplica: esta tarea no tiene tablas)
Criterios de aceptación:
- `src/lib/env.ts` ✔: validación con zod, perezosa (solo dentro de `getSupabaseEnv()`, nada se ejecuta al importar). `parseSupabaseEnv` es pura y la cubren 13 tests: casos válidos, http local, recorte de espacios, variable ausente, vacía o no válida, y las dos variables a la vez. El error nombra cada variable y remite a `.env.example`. `process.env.NEXT_PUBLIC_SUPABASE_URL` y `process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY` se referencian literalmente (líneas 79-80).
- Clientes y proxy ✔: siguen el patrón oficial de `@supabase/ssr` 0.12.7.
  - `server.ts` usa `await cookies()` y `setAll` dentro de un try/catch.
  - `client.ts` usa `createBrowserClient`.
  - `lib/supabase/proxy.ts` hace `getAll`/`setAll` sobre la petición y la respuesta, propaga las cabeceras anti-caché y llama a `getClaims()` justo después de crear el cliente.
  - `src/proxy.ts` exporta `proxy` y su `matcher`, como pide la documentación de Next 16 (`node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`).
  - No hay ninguna llamada a `getSession()`; solo aparece en un comentario de advertencia.
- D-02, D-04, D-06 y D-07 ✔: en `src/` no hay `any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `console.*` ni `service_role`. `git check-ignore` confirma que `.env`, `.env.local` y `.env.production` se ignoran. `.env.example` se puede commitear y contiene las dos variables.
- Ejecución con `next start` ✔ (servidor de pruebas en el puerto 3917, ya parado):
  - `GET /` devuelve 200.
  - Con una cookie `sb-*` basura también devuelve 200.
  - Con un token `base64-` caducado devuelve 200. Supabase escribe en el log del servidor un `AuthRetryableFetchError`, que es lo esperado al no existir el host ficticio; la respuesta no se ve afectada.
  - `/noexiste` devuelve 404.
- Fuera de alcance ✔: no hay migraciones (solo `.gitkeep`), seed, login, `.env.local` ni CLIs de Vercel o Supabase. Las únicas dependencias nuevas son `@supabase/ssr`, `@supabase/supabase-js` y `zod`.
- URL de producción pública en incógnito: PENDIENTE (despliegue). Depende del usuario y se verificará en otra iteración.

Valoración de la decisión de Develop (fallar rápido si faltan las variables): es aceptable. Lo he comprobado compilando y arrancando sin variables: todas las rutas dan 500 y el log del servidor muestra `EnvError` con las dos variables nombradas y cómo corregirlo. A tener en cuenta en el despliegue:
1. El build no falla aunque falten las variables. Una configuración incompleta en Vercel se despliega igualmente y solo se detecta al abrir la web, que dará 500.
2. Next incrusta las variables `NEXT_PUBLIC_*` durante el build. En Vercel hay que definirlas antes del build (o volver a desplegar después de añadirlas); no basta con añadirlas en tiempo de ejecución.

Al terminar borré `.next`, que es un artefacto ignorado por git; `next-env.d.ts` se habrá regenerado con el build y también está ignorado. No se ha modificado ningún archivo rastreado.
```
