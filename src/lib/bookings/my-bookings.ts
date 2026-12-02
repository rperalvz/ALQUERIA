import { z } from "zod";

import { countNights, formatStayDate, toCents } from "@/lib/bookings/price";
import { pickMainPhotoPath } from "@/lib/catalog/houses";
import { BUSINESS_TIME_ZONE, isValidIsoDate } from "@/lib/dates";

/**
 * «Mis reservas» del inquilino (T09): lectura, clasificación y reglas de
 * cancelación. Todo son funciones puras; "hoy" se inyecta (`todayMadrid()`),
 * igual que `public.today_madrid()` en la base de datos.
 */

/**
 * Columnas de `bookings` con su casa y las fotos de esta. `houses` y
 * `house_photos` son públicas, así que el embed por FK funciona; nunca se lee
 * `profiles` (P-01).
 */
export const MY_BOOKINGS_SELECT =
  "id, house_id, check_in, check_out, guests, total_price, status, cancelled_by, cancelled_at, houses(title, province, house_photos(path, position))";

export type BookingStatus = "confirmed" | "cancelled";

/** Reserva del inquilino tal y como la muestra «Mis reservas». */
export type MyBooking = Readonly<{
  id: string;
  houseId: string;
  houseTitle: string;
  houseProvince: string;
  /** Ruta de la foto principal de la casa, o `null` si no tiene fotos. */
  mainPhotoPath: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  /** `bookings.total_price` (fijado por la base de datos, R-04), en céntimos. */
  totalCents: number;
  status: BookingStatus;
  /** Quién canceló (`profiles.id`), o `null` si no consta. */
  cancelledBy: string | null;
  /** Instante de la cancelación (ISO 8601), o `null`. */
  cancelledAt: string | null;
}>;

const isoDate = z.string().refine(isValidIsoDate);
const timestamp = z.string().refine((value) => !Number.isNaN(Date.parse(value)));

export const myBookingRowSchema = z.object({
  id: z.string().min(1),
  house_id: z.string().min(1),
  check_in: isoDate,
  check_out: isoDate,
  guests: z.number().int().min(1),
  total_price: z.coerce.number().positive(),
  status: z.enum(["confirmed", "cancelled"]),
  cancelled_by: z.string().min(1).nullable(),
  cancelled_at: timestamp.nullable(),
  houses: z.object({
    title: z.string(),
    province: z.string(),
    house_photos: z.array(z.object({ path: z.string().min(1), position: z.number() })),
  }),
});

/** Fila de `bookings` (con su casa) ya validada por `myBookingRowSchema`. */
export type MyBookingRow = z.infer<typeof myBookingRowSchema>;

/**
 * Convierte una fila validada en reserva. `null` si las fechas no forman una
 * estancia válida (no debería ocurrir: lo garantiza la base de datos, R-02).
 */
export function toMyBooking(row: MyBookingRow): MyBooking | null {
  const nights = countNights(row.check_in, row.check_out);
  if (nights === null) {
    return null;
  }
  return {
    id: row.id,
    houseId: row.house_id,
    houseTitle: row.houses.title,
    houseProvince: row.houses.province,
    mainPhotoPath: pickMainPhotoPath(row.houses.house_photos),
    checkIn: row.check_in,
    checkOut: row.check_out,
    nights,
    guests: row.guests,
    totalCents: toCents(row.total_price),
    status: row.status,
    cancelledBy: row.cancelled_by,
    cancelledAt: row.cancelled_at,
  };
}

/**
 * Convierte las filas devueltas por Supabase en reservas.
 * @returns `null` si alguna fila no tiene el formato esperado (se trata como
 * error de lectura: nunca se muestra una lista incompleta como si fuera real).
 */
export function parseMyBookingRows(rows: unknown): MyBooking[] | null {
  const parsed = z.array(myBookingRowSchema).safeParse(rows);
  if (!parsed.success) {
    return null;
  }
  const bookings: MyBooking[] = [];
  for (const row of parsed.data) {
    const booking = toMyBooking(row);
    if (booking === null) {
      return null;
    }
    bookings.push(booking);
  }
  return bookings;
}

/**
 * C-02: solo se cancela una reserva confirmada cuya entrada es posterior a hoy
 * (en Madrid). Si entra hoy ya no se puede; si entra mañana, sí. Las fechas
 * `AAAA-MM-DD` se comparan como texto (orden lexicográfico = cronológico).
 */
export function canCancel(
  booking: Pick<MyBooking, "status" | "checkIn">,
  today: string,
): boolean {
  return booking.status === "confirmed" && booking.checkIn > today;
}

/**
 * Fase de la estancia:
 *   - "upcoming": confirmada y aún no ha empezado (se puede cancelar).
 *   - "in-progress": confirmada, ha empezado y aún no ha terminado.
 *   - "finished": confirmada y terminada (`check_out <= hoy`; se podrá valorar, T12).
 *   - "cancelled": cancelada.
 */
export type StayPhase = "upcoming" | "in-progress" | "finished" | "cancelled";

export function stayPhase(
  booking: Pick<MyBooking, "status" | "checkIn" | "checkOut">,
  today: string,
): StayPhase {
  if (booking.status === "cancelled") {
    return "cancelled";
  }
  if (booking.checkIn > today) {
    return "upcoming";
  }
  return booking.checkOut > today ? "in-progress" : "finished";
}

export type MyBookingGroups<T extends MyBooking = MyBooking> = Readonly<{
  /** Confirmadas con entrada posterior a hoy, por entrada ascendente. */
  upcoming: T[];
  /** Confirmadas en curso o terminadas, las más recientes primero. */
  past: T[];
  /** Canceladas, las canceladas más recientemente primero. */
  cancelled: T[];
}>;

function byId(a: MyBooking, b: MyBooking): number {
  return a.id.localeCompare(b.id);
}

function cancelledTime(booking: MyBooking): number {
  return booking.cancelledAt === null ? Number.NEGATIVE_INFINITY : Date.parse(booking.cancelledAt);
}

/**
 * Agrupa las reservas en próximas, en curso / pasadas y canceladas, y las
 * ordena (con desempates estables por fecha e id). No modifica la entrada.
 * Genérica para conservar los datos extra de cada reserva (p. ej. el inquilino
 * en el panel del anfitrión, T10).
 */
export function groupMyBookings<T extends MyBooking>(
  bookings: readonly T[],
  today: string,
): MyBookingGroups<T> {
  const upcoming: T[] = [];
  const past: T[] = [];
  const cancelled: T[] = [];

  for (const booking of bookings) {
    const phase = stayPhase(booking, today);
    if (phase === "cancelled") {
      cancelled.push(booking);
    } else if (phase === "upcoming") {
      upcoming.push(booking);
    } else {
      past.push(booking);
    }
  }

  upcoming.sort(
    (a, b) =>
      a.checkIn.localeCompare(b.checkIn) || a.checkOut.localeCompare(b.checkOut) || byId(a, b),
  );
  past.sort(
    (a, b) =>
      b.checkIn.localeCompare(a.checkIn) || b.checkOut.localeCompare(a.checkOut) || byId(a, b),
  );
  cancelled.sort((a, b) => {
    const timeA = cancelledTime(a);
    const timeB = cancelledTime(b);
    if (timeA !== timeB) {
      return timeA < timeB ? 1 : -1;
    }
    return b.checkIn.localeCompare(a.checkIn) || byId(a, b);
  });

  return { upcoming, past, cancelled };
}

/**
 * Quién mira la reserva:
 *   - "guest": el inquilino, en «Mis reservas» (T09).
 *   - "host": el anfitrión de la casa, en su panel (T10); `guestId` es el
 *     inquilino de la reserva.
 */
export type BookingViewer =
  | Readonly<{ role: "guest" }>
  | Readonly<{ role: "host"; guestId: string }>;

const GUEST_VIEWER: BookingViewer = { role: "guest" };

/**
 * Quién canceló, sin leer nombres de `profiles` (P-01). C-01: solo pueden
 * cancelar el inquilino o el anfitrión de la casa.
 *   - Inquilino: cualquier otro id es el anfitrión.
 *   - Anfitrión: el `guestId` de la reserva es el inquilino; cualquier otro id
 *     (no debería ocurrir) no se atribuye a nadie.
 * `null` (perfil borrado) no se atribuye a nadie.
 */
export function cancellationLabel(
  cancelledBy: string | null,
  userId: string,
  viewer: BookingViewer = GUEST_VIEWER,
): string {
  if (cancelledBy === null) {
    return "Cancelada";
  }
  if (cancelledBy === userId) {
    return "Cancelada por ti";
  }
  if (viewer.role === "guest") {
    return "Cancelada por el anfitrión";
  }
  return cancelledBy === viewer.guestId ? "Cancelada por el inquilino" : "Cancelada";
}

const CANCELLATION_DATE_FORMAT = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: BUSINESS_TIME_ZONE,
});

/**
 * Día de la cancelación en Madrid ("2 dic 2026"), o `null` si no hay fecha o
 * no es válida.
 */
export function formatCancellationDate(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : CANCELLATION_DATE_FORMAT.format(new Date(time));
}

const PHASE_LABELS: Readonly<Record<Exclude<StayPhase, "cancelled">, string>> = {
  upcoming: "Confirmada",
  "in-progress": "En curso",
  finished: "Terminada",
};

/**
 * Estado de una reserva para el usuario: «Confirmada», «En curso»,
 * «Terminada» o, si está cancelada, quién y cuándo («Cancelada por ti el
 * 2 dic 2026»).
 */
export function bookingStatusText(
  booking: MyBooking,
  today: string,
  userId: string,
  viewer: BookingViewer = GUEST_VIEWER,
): string {
  const phase = stayPhase(booking, today);
  if (phase !== "cancelled") {
    return PHASE_LABELS[phase];
  }
  const label = cancellationLabel(booking.cancelledBy, userId, viewer);
  const date = formatCancellationDate(booking.cancelledAt);
  return date === null ? label : `${label} el ${date}`;
}

/** "del dom, 10 ene 2027 al mié, 13 ene 2027". */
export function stayRangeLabel(checkIn: string, checkOut: string): string {
  return `del ${formatStayDate(checkIn)} al ${formatStayDate(checkOut)}`;
}
