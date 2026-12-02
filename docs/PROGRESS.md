# PROGRESS

Estado del desarrollo. Lo mantiene el **Orquestador**: se actualiza en el mismo commit que cierra cada tarea.

**Tarea actual:** T03 — Esquema + RLS + restricciones

## Tareas

Estados: ⏳ Pendiente · 🔄 En curso · ✅ PASS · ⛔ Bloqueada · ✂️ Recortada

| # | Tarea | Estado | Iteraciones | Revisión |
|---|---|---|---|---|
| T01 | Setup: Next.js + TS + Tailwind + ESLint + Vitest + Husky/commitlint | ✅ PASS | 2 | [T01-setup](reviews/T01-setup.md) |
| T02 | Supabase + primer despliegue en Vercel | ✅ PASS | 2 | [T02-supabase-vercel](reviews/T02-supabase-vercel.md) |
| T03 | Esquema + RLS + restricciones | ⏳ Pendiente | — | — |
| T04 | Seed: casas, fotos, usuarios de prueba | ⏳ Pendiente | — | — |
| T05 | Auth con roles | ⏳ Pendiente | — | — |
| T06 | Catálogo + filtros | ⏳ Pendiente | — | — |
| T07 | Ficha de casa | ⏳ Pendiente | — | — |
| T08 | Reservar | ⏳ Pendiente | — | — |
| T09 | Mis reservas + cancelar (guest) | ⏳ Pendiente | — | — |
| T10 | Panel host: reservas + cancelar | ⏳ Pendiente | — | — |
| T11 | Publicar casa | ⏳ Pendiente | — | — |
| T12 | Valorar estancia | ⏳ Pendiente | — | — |
| T13 | Estadísticas | ⏳ Pendiente | — | — |
| T14 | *(Opcional)* Subida de fotos | ⏳ Pendiente | — | — |
| T15 | *(Opcional)* Editar casa | ⏳ Pendiente | — | — |
| T16 | Pulido final y entrega | ⏳ Pendiente | — | — |

## Decisiones

<!-- Formato: AAAA-MM-DD — decisión y motivo -->
- 2026-12-02 — Stack: Next.js + Supabase + Vercel. Tema: reservas de casas rurales.
- 2026-12-02 — Seguimiento en archivos del repo (SPEC/PROGRESS/reviews) en lugar de issues de GitHub.
- 2026-12-02 — T01: commitlint usa una regla propia `subject-lowercase-start` (en lugar de `subject-case`) para exigir descripción en minúscula admitiendo un id de tarea delante (`fix(review-2): T08 ...`).
- 2026-12-02 — T01: se mantienen `cacheComponents` y `partialPrefetching` de la plantilla de Next 16.4. En T02/T05, el acceso a `cookies()` (Supabase SSR) deberá ir dentro de `<Suspense>`.
- 2026-12-02 — T01: `AGENTS.md` (generado por Next y reescrito por `next dev`) se versiona para no dejar el árbol sucio.
- 2026-12-02 — Commits sin atribución a Claude (sin `Co-Authored-By`), por decisión del usuario; aplicado como política gestionada del equipo.
- 2026-12-02 — T02: despliegue vía GitHub + importación en el panel de Vercel (decisión del usuario).
- 2026-12-02 — T02: si faltan las variables de Supabase, el proxy lanza `EnvError` y todas las rutas dan 500 (fallo rápido, D-07). Las `NEXT_PUBLIC_*` se fijan en el build: definirlas en Vercel antes de desplegar.
- 2026-12-02 — T02: producción en https://alqueria-woad.vercel.app. En Vercel, las variables `NEXT_PUBLIC_*` van como tipo Config (no Secret) y la clave se llama `NEXT_PUBLIC_SUPABASE_ANON_KEY` (valor `sb_publishable_…`).

## Bloqueos

