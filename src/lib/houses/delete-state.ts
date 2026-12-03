/** Estado del formulario de eliminar casa (T18). Sin `"use server"`: lo usan cliente y servidor. */
export type DeleteHouseState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "error"; message: string }>;

export const INITIAL_DELETE_HOUSE_STATE: DeleteHouseState = { status: "idle" };
