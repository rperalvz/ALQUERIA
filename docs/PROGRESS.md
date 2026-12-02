# PROGRESS

Estado del desarrollo. Lo mantiene el **Orquestador**: se actualiza en el mismo commit que cierra cada tarea.

**Tarea actual:** T02 — Supabase + primer despliegue en Vercel

## Tareas

Estados: ⏳ Pendiente · 🔄 En curso · ✅ PASS · ⛔ Bloqueada · ✂️ Recortada

| # | Tarea | Estado | Iteraciones | Revisión |
|---|---|---|---|---|
| T01 | Setup: Next.js + TS + Tailwind + ESLint + Vitest + Husky/commitlint | ✅ PASS | 2 | [T01-setup](reviews/T01-setup.md) |
| T02 | Supabase + primer despliegue en Vercel | ⏳ Pendiente | — | — |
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

## Bloqueos
