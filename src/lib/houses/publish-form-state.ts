import type { PublishCheckboxField, PublishField } from "@/lib/houses/publish-schema";

/** Lo que había escrito el usuario, para no vaciar el formulario si hay errores. */
export type PublishFormValues = Readonly<
  Record<PublishField, string> & Record<PublishCheckboxField, boolean>
>;

/**
 * Estado que devuelve la Server Action de publicar a `useActionState`. No hay
 * estado de éxito: al publicar, la action redirige al panel con el aviso.
 */
export type PublishFormState =
  | Readonly<{ status: "idle" }>
  | Readonly<{
      status: "error";
      message: string;
      fieldErrors: Readonly<Partial<Record<PublishField, string>>>;
      values: PublishFormValues;
    }>;

export const INITIAL_PUBLISH_STATE: PublishFormState = { status: "idle" };

export const EMPTY_PUBLISH_VALUES: PublishFormValues = {
  title: "",
  description: "",
  province: "",
  pricePerNight: "",
  maxGuests: "",
  bedrooms: "",
  petsAllowed: false,
  hasPool: false,
  hasWifi: false,
};
