# T15 — Editar casa

## Iteración 1 — PASS
VEREDICTO: PASS
Tarea: T15 — (Opcional) Editar casa (H-01)

Checks, ejecutados por Testing:
- lint ✔: `eslint --max-warnings=0`, sin salida de error.
- typecheck ✔: `tsc --noEmit`, limpio.
- test ✔: 71 archivos y 986 tests pasan.
- build ✔: compila, y `/anfitrion/casas/[id]/editar` aparece como ruta con Partial Prerender (◐).
- test:db ✔: 410 comprobaciones superadas, 26 de ellas en `95_edit_house.sql`. Docker se ejecutó de verdad.

Reglas verificadas: H-01 ✔ H-02 ✔ R-03 ✔ R-04 ✔ D-01 ✔ D-02 ✔ D-03 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔

Criterios de aceptación
1. Página de edición ✔: `PanelShell role="host"`; `EditHouse` (lee `params` y cookies) dentro de `<Suspense>`; id validado con `z.guid()` en `fetchEditableHouse`; la casa se filtra por `id` y `host_id`; casa ajena, inexistente o id inválido dan el mismo aviso `not_found`, sin formulario y sin revelar nada. Cubierto por tests.
2. Enlace «Editar» ✔: en cada casa de «Tus casas» (título en `sr-only`) y en la página de fotos. Ambos con test.
3. Formulario ✔: `house-form-fields.tsx` compartido (`publish-house-form` refactorizado para usarlo); campos, límites, zod y provincias de T11; precargado; nota «solo afecta a las reservas nuevas».
4. Server Action ✔: `updateHouseAction` con `useActionState` y `<form action>` (funciona sin JS); valida sesión y rol, luego id y datos con zod, antes del UPDATE; `buildHouseUpdate` envía solo 9 columnas, nunca `id`, `host_id` ni `created_at` (test con cliente que intenta colarlos).
5. H-01 por RLS, sin migración nueva ✔ (`supabase/migrations/` no cambia). Mutaciones de prueba sobre la política de UPDATE en una copia en el scratchpad:
   - `with check (host_id = auth.uid())` → `with check (true)`: falla `95` («ni su dueño puede traspasar la casa»).
   - `host_id = auth.uid()` → `true` en `using`: falla `95`.
   - `grant update on houses to anon`: falla `95` («anon no tiene privilegio de UPDATE»).
   - Quitar la cláusula `exists(... role = 'host')` de `using`: pasa todo; defensa redundante (un guest no puede ser dueño de una casa: INSERT exige rol host y el rol es inmutable). No es un fallo de T15; la regla ya la prueba el set previo.
   Los tests no son tautológicos: UPDATE exacto de la app con `RETURNING id`, 0 filas para host ajeno y guest, estado de las casas sin cambios después. Cubren también H-02 en UPDATE y R-03/R-04 (reservas existentes intactas; las nuevas usan precio y capacidad nuevos).
6. Tras guardar ✔: `revalidatePath` de `/casas/<id>`, `/` y `/anfitrion`; `redirect` a `/anfitrion?editada=<id>`; el panel muestra el aviso solo si el id es de una casa del anfitrión (con test).
7. Errores traducidos ✔: `editErrorMessage`/`EDIT_MESSAGES` cubren 42501, 23514 (atribuido al campo), 22003, JWT caducado y error genérico; mensajes para fallo de perfil y de carga; test de que no se filtra texto de Postgres; sin `console.*`, `any` ni `@ts-ignore`.
8. Alcance ✔: sin edición de fotos ni borrado de casas; reservas existentes intactas (probado en SQL).
9. Calidad general ✔: tests en `edit.test.ts` (17 casos), `edit-queries.test.ts`, `edit-house.test.tsx`, más `host-houses`, `house-photos` y `publish-errors`; campos extraídos en lugar de duplicados; etiquetas y `aria-*` correctos.

Observación no bloqueante: `updateHouseAction` (revalidate y redirect) no tiene test propio; `publishHouseAction` tampoco, y su lógica está cubierta en `updateHouse`.
