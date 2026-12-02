# T01 — Setup

## Iteración 1 — FAIL

```
VEREDICTO: FAIL
Tarea: T01 — Setup: Next.js + TS estricto + Tailwind + ESLint + Vitest + scripts typecheck/test + Husky/commitlint
Checks: lint ✔ typecheck ✔ test ✔ build ✔ (sin warnings; repetidos tras borrar `.next` y `next-env.d.ts`, y otra vez lint+typecheck después del build)

1. [T01 commitlint / CLAUDE.md "Commits": `<tipo>(<ámbito>): <descripción en minúsculas, imperativo>`] commitlint.config.mjs:8 — La regla `subject-case` relajada a `[2, "never", ["start-case","pascal-case","upper-case"]]` deja pasar más de lo necesario. Sí admite "T08 …", pero también cualquier descripción que empiece por mayúscula. Lo he probado con `npx commitlint`:
   - `feat: Validar capacidad` pasa (con la config-conventional por defecto se rechazaba)
   - `feat: Añadir algo` pasa
   - `feat: Añadir Página Inicial` pasa (la detección de start-case falla con letras acentuadas, así que es justo el caso que la regla dice cubrir)
   Por eso el hook no garantiza la convención del proyecto de "descripción en minúsculas".
   Corrección: desactivar `subject-case` (`[0]`) y añadir en `commitlint.config.mjs` un plugin local con una regla propia. La regla quita un prefijo de id de tarea (`/^T\d{2,}\s+/`) y rechaza el asunto si lo que queda empieza por mayúscula (`/^\p{Lu}/u`). Ejemplo: `plugins: [{ rules: { "subject-lowercase-start": ({ subject }) => { const rest = (subject ?? "").replace(/^T\d{2,}\s+/, ""); return [!/^\p{Lu}/u.test(rest), "la descripción debe empezar en minúscula (se admite un id de tarea como T08)"]; } } }]` y `rules: { "subject-case": [0], "subject-lowercase-start": [2, "always"] }`. Después comprobar con `npx commitlint` que siguen pasando `feat(ui): añadir página inicial` y `fix(review-2): T08 validar capacidad máxima de la casa`, y que fallan `cosas varias`, `feat: Validar capacidad`, `feat: Añadir Página Inicial` y `feat: AÑADIR ALGO`.

Criterios verificados correctamente (sin fallos):
- TS `strict: true` y alias `@/*` → `./src/*` (tsconfig.json). En src/ y en la config no hay `any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable` ni `console.log`.
- Tailwind v4 funciona. `globals.css` solo tiene `@import "tailwindcss"` y el loader `@tailwindcss/turbopack` sale en el build: el CSS generado contiene `.text-emerald-800`. La página inicial es mínima, no hay `public/` ni restos de la plantilla (ni Geist ni imágenes).
- `npm test` ejecuta `vitest run` una sola vez. `src/lib/site.test.ts` tiene 4 tests reales que importan desde `@/lib/site`.
- Scripts presentes: dev, build, start, lint (`--max-warnings=0`), typecheck, test y prepare.
- Hook: `.husky/commit-msg` llama a commitlint y `core.hooksPath` = `.husky/_`. Probado con archivos temporales, sin hacer commit: llamado directamente y a través del wrapper `.husky/_/commit-msg`, el mensaje no convencional sale con código 1 y el válido con 0.
- `.gitignore` conserva `.env*` y `!.env.example`, e ignora `next-env.d.ts`, `.next` y `*.tsbuildinfo`. No hay secretos.
- Fuera de alcance: no hay Supabase, zod ni clientes. `supabase/migrations` solo tiene `.gitkeep`. No hay `.env.local`. zod y postcss solo aparecen como dependencias transitivas (de eslint-plugin-react-hooks y de next/vite), no directas. README.md, CLAUDE.md, docs/ (salvo PROGRESS.md) y .claude/ no tienen cambios.

Valoración de las decisiones de Develop:
- (a) No es aceptable tal como está: ver el fallo 1.
- (b) Es aceptable. He mirado create-next-app 16.4.6 en la caché de npx: `cacheComponents: true` es su valor por defecto, y él mismo inyecta `cacheComponents`, `partialPrefetching` y la regla turbopack de `@tailwindcss/turbopack`. Un aviso para el Orquestador: con Cache Components, en T02 y T05 el acceso a `cookies()` (sesión de Supabase) tendrá que ir dentro de `<Suspense>`, o el build fallará. No es un fallo de T01.
- (c) Es aceptable. `LayoutProps` es un global que genera `next typegen`/build en `.next/types`, y he confirmado que `typecheck` pasa en limpio con el tipado manual.

Nota para el commit (no es un fallo): con `core.fileMode=false`, git guardará `.husky/commit-msg` como 100644 (lo comprobé con un índice temporal). Husky 9 lo ejecuta con `sh -e`, así que funciona igual. Si quieres que quede ejecutable en el repo, haz `git update-index --chmod=+x .husky/commit-msg` después de `git add`.
```
