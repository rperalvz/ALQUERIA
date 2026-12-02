import { MAX_PHOTOS_PER_HOUSE } from "@/lib/houses/photo-limits";

/**
 * Siguiente `position` de una casa: una más que la mayor (0 si no hay fotos).
 * La portada es la de menor `position`, así que una foto nueva nunca la
 * desplaza. Los huecos que dejan los borrados no se reutilizan.
 */
export function nextPhotoPosition(positions: readonly number[]): number {
  return positions.length === 0 ? 0 : Math.max(...positions) + 1;
}

/** ¿Cabe una foto más en la casa? */
export function hasPhotoSlot(currentCount: number): boolean {
  return currentCount < MAX_PHOTOS_PER_HOUSE;
}

/** Cuántas fotos más caben en la casa (nunca negativo). */
export function remainingPhotoSlots(currentCount: number): number {
  return Math.max(0, MAX_PHOTOS_PER_HOUSE - currentCount);
}
