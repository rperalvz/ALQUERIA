# T08 — Reservar

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T08 — Reservar
Checks: lint ✔ typecheck ✔ test ✔ (389) build ✔ (no new warnings) test:db ✔ (202 checks)
Directrices: D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔
Reglas verificadas: R-01 ✔ R-02 ✔ R-03 ✔ R-04 ✔ R-05 ✔ R-06 ✔ · Sección 5 (fechas encadenadas) ✔
Criterios de aceptación: 1 ✔ 2 ✔ 3 ✔ 4 ✔ 5 ✔ 6 ✔ 7 ✔

**Cómo lo he comprobado**
- **Diff contra cada directriz.**
  - No hay `any`, `@ts-ignore`, `console.*`, `eslint-disable` ni `service_role` en el código nuevo.
  - `"use client"` solo está en `booking-form.tsx` y `date-range-fields.tsx`. `BookingPanel` y `BookingNotice` son de servidor.
  - La action valida `houseId` con zod (`z.guid`) antes de leer la casa, y fechas y huéspedes antes del INSERT.
  - El INSERT solo envía `house_id`, `check_in`, `check_out` y `guests`.
  - Todos los errores de BD y de sesión tienen un mensaje para el usuario.
- **Alcance.** No hay cambios en migraciones, seed, `.env*` ni `.claude/`. No se ha hecho nada de T09/T10: la confirmación solo enlaza a `/mis-reservas`, que ya existía.
- **Pruebas de mutación** (copia en el scratchpad, una cada vez): 27 de 29 hacen fallar algún test.
  - `create.ts`: quitar el rol guest, la casa propia o la comprobación de sesión nula; enviar `total_price`; calcular «hoy» en UTC.
  - `schema.ts`: quitar «hoy», `max` y `min` de huéspedes, `nights <= 0` y `MAX_NIGHTS`.
  - `errors.ts`: 23P01, el CHECK de salida, «anterior a hoy», huéspedes y 42501.
  - `price.ts`: redondeo, multiplicación y `countNights`.
  - `date-range.ts`: las 5 mutaciones.
  - Además: el orden en `access.ts`, el `min` de hoy en `DateRangeFields`, el aviso «es tuya» y `addDays`.
- **Casos límite del esquema zod.** He probado espacios, el 30 de febrero, `"1e1"`, campos vacíos, exactamente 90 noches (se acepta) y 91 (se rechaza). En todos el campo y el mensaje son los correctos.
- **Prueba en vivo con `next start` contra producción, solo como visitante:**
  - `/casas/[id]` no muestra formulario. Muestra el aviso con «inicia sesión» (`/login?next=/casas/<id>`) y «crea una cuenta».
  - El catálogo sigue siendo un GET con `check_in`/`check_out`. Con `?check_in=2027-03-01&check_out=2027-03-05` se rellenan los valores y la salida tiene `min="2027-03-02"`. Sin fechas, entrada `min` = hoy y salida `min` = hoy + 1.
- **Aviso 1 de Develop (error de prerender «unstable value `new Date()`»).** No lo introduce T08. Compilé HEAD (`9c52f04`) en el scratchpad y da el mismo error, una vez por petición a `/`. `/casas/[id]` no lo produce, ni con el árbol actual ni con HEAD.
- No he creado ninguna reserva en producción. Los ficheros temporales del scratchpad están borrados y el árbol de trabajo sigue igual.

**Observaciones (no bloquean, pero requieren decisión o seguimiento)**
1. **`MAX_NIGHTS = 90`** (`src/lib/bookings/price.ts:27`, que aplica `src/lib/bookings/schema.ts:70`).
   - Es una restricción de negocio que no está en SPEC: rechaza estancias de más de 90 noches, que R-02 permite.
   - La justificación del desbordamiento solo se da con precios cercanos al máximo de `numeric(10,2)`. Sin el tope, ese caso daría 22003, que la app ya traduce al mensaje genérico.
   - Antes del commit, apúntalo en PROGRESS.md (Decisiones) o confírmalo con el usuario. Si no se aprueba, Develop tendría que quitarlo.
   - Detalle de UX: el mensaje muestra la fecha límite en ISO («2027-04-15») y no con `formatStayDate`.
2. **Conexión del encadenado en `DateRangeFields` sin test** (`src/components/dates/date-range-fields.tsx:84`).
   - Si se quita la llamada a `reconcileCheckOut` en el `onChange` de la entrada, la mutación sobrevive.
   - La lógica sí está cubierta (`reconcileCheckOut` en `date-range.test.ts`), así que D-08 se cumple. Los tests corren en el entorno `node`, sin DOM.
3. **`FilterForm` sin ningún test** (`src/components/catalog/filter-form.tsx`).
   - Si se quita `defaultCheckIn`, la mutación sobrevive. Ya era así desde T06.
   - Merece un test de HTML en T17, que vuelve a tocar este formulario.
4. **Error de prerender en `/`** (`todayMadrid()` en `src/components/catalog/catalog.tsx`). Viene de T06 y conviene anotarlo como deuda en PROGRESS.md.
5. **Aviso 2 de Develop.** El enlace «crea una cuenta» no vuelve a la ficha porque `/registro` no admite `next` (T05). Es aceptable dentro del alcance.
6. **Etiqueta de un test de BD.** En `supabase/tests/30_booking_flow.sql:266`, el caso «R-05» con `host1` también lo rechaza la cláusula de rol (R-06), así que no aísla R-05. El caso aislado sí existe en `10_rls_and_rules.sql:546-556` (guest dueño de una casa), así que R-05 está cubierta.

**Nota del Orquestador:** la observación 1 (`MAX_NIGHTS = 90`) la aprobó el usuario antes del commit y está anotada en las Decisiones de `PROGRESS.md`.
