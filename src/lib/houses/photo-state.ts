/** Resultado de registrar una foto (lo que devuelve la Server Action al cliente). */
export type RegisterPhotoResult =
  | Readonly<{ status: "ok"; houseId: string }>
  | Readonly<{ status: "error"; message: string }>;

/** Resultado de borrar una foto. `orphan`: la fila se borró pero el archivo no. */
export type DeletePhotoResult =
  | Readonly<{ status: "ok"; houseId: string; orphan: boolean }>
  | Readonly<{ status: "error"; message: string }>;

/** Estado del botón de borrar (`useActionState`): al borrar, la action redirige. */
export type DeletePhotoState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "error"; message: string }>;

export const INITIAL_DELETE_PHOTO_STATE: DeletePhotoState = { status: "idle" };
