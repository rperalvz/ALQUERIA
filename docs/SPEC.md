# SPEC — App de reservas de casas rurales

Especificación funcional y lista de tareas. El Orquestador la usa para repartir el trabajo;
Develop y Testing la usan como referencia de los criterios de aceptación.

## 1. Resumen

Plataforma sencilla tipo Airbnb para casas rurales:
- **Anfitriones** publican casas y gestionan sus reservas.
- **Inquilinos** buscan, filtran, reservan, cancelan y valoran sus estancias.

**Stack**: Next.js (App Router, TypeScript) · Supabase (Postgres, Auth, Storage) · Vercel.

## 2. Roles

| Rol | Puede |
|---|---|
| `host` (Anfitrión) | Publicar casas · ver reservas de sus casas · cancelar reservas de sus casas · ver estadísticas de sus casas |
| `guest` (Inquilino) | Buscar y filtrar casas · reservar · ver y cancelar sus reservas · valorar estancias terminadas |
| Visitante (sin login) | Ver catálogo, fichas de casas y valoraciones |

- El rol se elige en el registro (`raw_user_meta_data.role`); un trigger crea la fila en `profiles`.
- El usuario **no puede cambiar su rol** después del registro.

## 3. Modelo de datos

```
profiles      id (PK, = auth.users.id) · full_name · role ('host'|'guest') · created_at
houses        id · host_id → profiles · title · description · province · price_per_night
              max_guests · bedrooms · pets_allowed · has_pool · has_wifi · created_at
house_photos  id · house_id → houses · path · position
bookings      id · house_id → houses · guest_id → profiles · check_in · check_out · guests
              total_price · status ('confirmed'|'cancelled') · cancelled_by → profiles
              cancelled_at · created_at
reviews       id · booking_id → bookings (UNIQUE) · house_id · guest_id · rating (1–5)
              comment · created_at
```

Fotos en Supabase Storage, bucket público `house-photos`, ruta `<house_id>/<n>.webp`.

## 4. Reglas de negocio

### Reservas
| Código | Regla | Garantía |
|---|---|---|
| R-01 | No puede haber dos reservas **confirmadas** solapadas en la misma casa | `EXCLUDE USING gist (house_id WITH =, daterange(check_in, check_out, '[)') WITH &&) WHERE (status = 'confirmed')` |
| R-02 | `check_out > check_in` y `check_in >= hoy` | zod + `CHECK` en BD |
| R-03 | `1 <= guests <= houses.max_guests` | zod + trigger en BD |
| R-04 | `total_price = noches × price_per_night`, calculado en el servidor (nunca viene del cliente) | Función pura testeada |
| R-05 | Un anfitrión no puede reservar sus propias casas | RLS / validación |
| R-06 | Solo un `guest` puede crear reservas | RLS |

### Cancelaciones
| Código | Regla | Garantía |
|---|---|---|
| C-01 | Pueden cancelar **el inquilino de la reserva** o **el anfitrión de la casa** | Función SQL `cancel_booking(id)` que comprueba permisos |
| C-02 | Solo se cancela una reserva `confirmed` cuyo `check_in` sea posterior a hoy | `cancel_booking` |
| C-03 | Cancelar no borra: cambia `status`, guarda `cancelled_by` y `cancelled_at` | `cancel_booking` |
| C-04 | Al cancelar, las fechas quedan libres (R-01 solo aplica a `confirmed`) | Restricción con `WHERE` |
| C-05 | Las reservas no se pueden modificar por `UPDATE` directo; solo vía `cancel_booking` | RLS sin política de UPDATE |

### Valoraciones
| Código | Regla | Garantía |
|---|---|---|
| V-01 | Solo el inquilino de una reserva `confirmed` **ya terminada** (`check_out <= hoy`) puede valorarla | RLS |
| V-02 | Una valoración por reserva | `UNIQUE(booking_id)` |
| V-03 | `rating` entre 1 y 5; comentario de 0 a 1000 caracteres | zod + `CHECK` |

### Casas
| Código | Regla | Garantía |
|---|---|---|
| H-01 | Solo un `host` crea casas, y solo él edita las suyas | RLS |
| H-02 | `price_per_night > 0`, `max_guests >= 1`, `bedrooms >= 1` | zod + `CHECK` |
| H-03 | *(T18)* Solo el anfitrión dueño elimina su casa, y solo si **no tiene ninguna reserva** (las reservas conservan el historial y no se borran); al eliminarla se borran sus fotos | RLS de DELETE + `bookings.house_id` `ON DELETE RESTRICT` + app |

### Perfiles
| Código | Regla | Garantía |
|---|---|---|
| P-01 | Un visitante no puede listar los perfiles (nombre y rol de todos los usuarios). Solo se expone el nombre visible que haga falta (anfitrión de una casa, autor de una valoración y, solo para el anfitrión de la casa, el inquilino de cada reserva); cada usuario lee su propio perfil completo. *Provisional: se revisará para dejarlo definitivo.* | RLS / vista o función con columnas mínimas |

## 5. Búsqueda y filtros

Filtros combinables en el catálogo: provincia · nº de personas (`max_guests >= n`) · precio máximo por noche ·
mascotas · piscina · wifi · **disponibilidad entre dos fechas** (excluye casas con reservas `confirmed` solapadas).
Los filtros viven en la URL (`?province=...&guests=...`) para que se puedan compartir.
En los campos de fecha (filtro de disponibilidad y formulario de reserva) no se pueden elegir días imposibles:
la entrada empieza en hoy y la salida en el día siguiente a la entrada (ayuda de UX; la validación del servidor se mantiene).

*(Opcional, T17)* El precio pasa a ser un **rango mínimo–máximo** con un deslizador de dos tiradores y un
mini histograma con cuántas casas hay en cada tramo de precio.

## 6. Estadísticas

- **Por casa (público)**: valoración media, nº de valoraciones, distribución 1★–5★.
- **Panel del anfitrión**: reservas confirmadas, ingresos, noches ocupadas en el mes, valoración media,
  **tasa de cancelación** (y quién canceló).
- Las reservas canceladas **no cuentan** para ingresos ni ocupación.

## 7. Tareas

Cada tarea pasa por el bucle Develop → Testing hasta PASS. Rastro en `docs/reviews/`.
Se ejecutan en el orden de la tabla (T17 va antes de T16).

| # | Tarea | Criterio de aceptación principal |
|---|---|---|
| T01 | Setup: Next.js + TS estricto + Tailwind + ESLint + Vitest + scripts `typecheck`/`test` + Husky/commitlint | Los 4 checks en verde; commit no convencional rechazado |
| T02 | Supabase: clientes con `@supabase/ssr`, `.env.example`, **primer despliegue en Vercel** | URL de producción pública en incógnito |
| T03 | Esquema + RLS + restricciones (secciones 3 y 4) como migraciones en `supabase/migrations/` | Todas las tablas con RLS; R-01 probada con un insert solapado |
| T04 | Seed: 8–10 casas, fotos optimizadas en Storage, usuarios de prueba (1 host, 1 guest) | Catálogo con datos y fotos visibles |
| T05 | Auth: registro con rol, login, logout, protección de rutas por rol; restringir la lectura de perfiles (P-01) | Un guest no entra en el panel de host y viceversa; un visitante no lista perfiles |
| T06 | Catálogo + filtros (sección 5) | Cada filtro testeado, incluida la disponibilidad |
| T07 | Ficha de casa: galería, datos, valoraciones y media | Visible sin login |
| T08 | Reservar: formulario, cálculo de precio, errores de solape y capacidad | R-01..R-06 cubiertas con tests |
| T09 | "Mis reservas" (guest) + cancelar | C-01..C-04; no se cancela una reserva pasada |
| T10 | Panel host: reservas de mis casas + cancelar | El host solo ve reservas de sus casas |
| T11 | Publicar casa (host) | H-01, H-02 |
| T12 | Valorar estancia terminada | V-01..V-03 |
| T13 | Estadísticas (sección 6) | Las canceladas excluidas; función de agregación testeada |
| T14 | *(Opcional)* Subida de fotos por el anfitrión | Solo a carpetas de sus casas |
| T15 | *(Opcional)* Editar casa | H-01 |
| T17 | *(Opcional)* Filtro de precio con rango e histograma | Rango mín–máx en la URL (`min_price`/`max_price`); el histograma refleja los precios reales; funciona sin JavaScript |
| T16 | Pulido final: README, verificación en incógnito, usuarios de prueba documentados | Checklist de entrega completa |
| T18 | *(Opcional, posterior a la entrega)* Eliminar casa desde la web (anfitrión) | H-03: solo el dueño y solo sin reservas; confirmación explícita que funciona sin JavaScript; fotos de Storage borradas; el resto de casas y reservas intactos |

**Orden de recorte si falta tiempo**: T17 → T14 → T15 → gráficas de T13 (dejar números) → panel de T13 (dejar solo stats por casa).
**Nunca se recorta**: despliegue público, bucle con Testing, rastro de revisiones.
