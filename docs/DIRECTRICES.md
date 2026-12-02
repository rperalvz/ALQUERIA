# DIRECTRICES

Reglas obligatorias para **Develop**. **Testing** las verifica una a una.
Cada fallo se reporta con su código (`D-XX`).

## Calidad automática

- **D-01 — Checks en verde.** `lint`, `typecheck`, `test` y `build` terminan sin errores ni warnings nuevos.
- **D-02 — Tipado estricto.** `strict: true` en TypeScript. Prohibido `any` y `@ts-ignore`.

## Seguridad

- **D-03 — Validar toda entrada.** Toda Server Action o Route Handler valida sus datos con `zod` antes de usarlos.
- **D-04 — Sin secretos en el código.** Las claves se leen de `process.env`. La `service_role` de Supabase nunca se importa en código de cliente. `.env*` está en `.gitignore`, salvo `.env.example`.
- **D-05 — RLS activado.** Toda tabla de Supabase tiene Row Level Security con políticas explícitas, versionadas en `supabase/migrations/`.

## Código

- **D-06 — Server first.** Los componentes son Server Components salvo que necesiten estado o eventos. `"use client"` solo en el componente mínimo necesario.
- **D-07 — Errores controlados.** Las operaciones con la base de datos gestionan el error y muestran al usuario un mensaje comprensible. Nada de fallos silenciosos ni de `console.log` en el código entregado.
- **D-08 — Tests de lo nuevo.** Cada funcionalidad nueva incluye al menos un test de su lógica principal.
