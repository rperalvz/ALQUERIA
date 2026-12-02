import type { ReviewField } from "@/lib/reviews/schema";

/** Lo que había escrito el usuario, para no vaciar el formulario si hay errores. */
export type ReviewFormValues = Readonly<Record<ReviewField, string>>;

/**
 * Estado que devuelve la Server Action de valorar a `useActionState`. No hay
 * estado de éxito: al guardar, la action redirige a «Mis reservas» con el aviso.
 */
export type ReviewFormState =
  | Readonly<{ status: "idle" }>
  | Readonly<{
      status: "error";
      message: string;
      fieldErrors: Readonly<Partial<Record<ReviewField, string>>>;
      values: ReviewFormValues;
    }>;

export const INITIAL_REVIEW_STATE: ReviewFormState = { status: "idle" };

export const EMPTY_REVIEW_VALUES: ReviewFormValues = { rating: "", comment: "" };
