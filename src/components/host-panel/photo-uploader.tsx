"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { PHOTOS_BUCKET } from "@/lib/catalog/houses";
import { PHOTO_ACCEPT, MAX_PHOTOS_PER_HOUSE } from "@/lib/houses/photo-limits";
import { registerPhotoAction } from "@/lib/houses/photo-actions";
import { convertToWebp } from "@/lib/houses/photo-convert";
import { uploadPhotos, type UploadSummary } from "@/lib/houses/photo-upload";
import { createClient } from "@/lib/supabase/client";

type PhotoUploaderProps = Readonly<{
  houseId: string;
  /** Fotos que ya tiene la casa. */
  existingCount: number;
}>;

type UploaderState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "busy"; index: number; total: number }>
  | Readonly<{ status: "result"; summary: UploadSummary }>;

const subscribe = () => () => {};

/** `false` en el servidor y antes de hidratar; `true` cuando ya funciona el JavaScript. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/**
 * Control de subida de fotos (solo anfitriones; lo decide la página). Reduce
 * cada imagen a WebP (≤ 1280 px y ≤ 2 MB) en el navegador, la sube a Storage
 * con la sesión del usuario y registra la fila con una Server Action (ver
 * `uploadPhotos`). Necesita JavaScript: sin él se muestra un aviso en lugar del
 * control. La seguridad no depende de este componente: la política de Storage
 * y la Server Action lo vuelven a comprobar todo.
 */
export function PhotoUploader({ houseId, existingCount }: PhotoUploaderProps) {
  const hydrated = useHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<UploaderState>({ status: "idle" });

  if (!hydrated) {
    return (
      <noscript>
        <p className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-900">
          Para subir fotos hace falta tener JavaScript activado en el navegador. Actívalo y recarga
          la página.
        </p>
      </noscript>
    );
  }

  const busy = state.status === "busy";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = formRef.current?.elements.namedItem("photos");
    const files = input instanceof HTMLInputElement && input.files ? Array.from(input.files) : [];

    setState({ status: "busy", index: 0, total: files.length });
    const summary = await uploadPhotos(
      {
        convert: convertToWebp,
        upload: (path, blob) =>
          createClient()
            .storage.from(PHOTOS_BUCKET)
            .upload(path, blob, { contentType: "image/webp", upsert: false, cacheControl: "31536000" }),
        register: registerPhotoAction,
        newId: () => crypto.randomUUID(),
      },
      {
        houseId,
        files,
        existingCount,
        onProgress: (index, total) => setState({ status: "busy", index, total }),
      },
    );
    setState({ status: "result", summary });
    if (summary.status === "done" && summary.outcomes.some((outcome) => outcome.status === "ok")) {
      formRef.current?.reset();
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-3" aria-busy={busy}>
      <div className="flex flex-col gap-1">
        <label htmlFor="house-photos-input" className="text-sm font-medium text-stone-800">
          Añadir fotos
        </label>
        <input
          id="house-photos-input"
          name="photos"
          type="file"
          accept={PHOTO_ACCEPT}
          multiple
          disabled={busy}
          aria-describedby="house-photos-hint"
          className="text-sm text-stone-800 file:mr-3 file:rounded-md file:border file:border-stone-300 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-stone-50"
        />
        <p id="house-photos-hint" className="text-xs text-stone-500">
          JPEG, PNG o WebP. Se reducen a un máximo de 1280 px antes de subirlas. Hasta{" "}
          {MAX_PHOTOS_PER_HOUSE} fotos por casa.
        </p>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="self-start rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Subiendo…" : "Subir fotos"}
      </button>

      <UploadFeedback state={state} />
    </form>
  );
}

function UploadFeedback({ state }: Readonly<{ state: UploaderState }>) {
  if (state.status === "idle") {
    return null;
  }
  if (state.status === "busy") {
    return (
      <p role="status" className="text-sm text-stone-700">
        {state.index === 0
          ? "Preparando…"
          : `Subiendo la foto ${state.index} de ${state.total}…`}
      </p>
    );
  }
  if (state.summary.status === "rejected") {
    return (
      <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
        {state.summary.message}
      </p>
    );
  }

  const failures = state.summary.outcomes.flatMap((outcome) =>
    outcome.status === "error" ? [outcome] : [],
  );
  const uploaded = state.summary.outcomes.length - failures.length;

  return (
    <div className="flex flex-col gap-2">
      {uploaded > 0 ? (
        <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {uploaded === 1 ? "Se ha subido 1 foto." : `Se han subido ${uploaded} fotos.`}
        </p>
      ) : null}
      {failures.length > 0 ? (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-medium">
            {failures.length === 1 ? "No se ha podido subir 1 foto:" : `No se han podido subir ${failures.length} fotos:`}
          </p>
          <ul className="list-disc pl-5">
            {failures.map((failure, index) => (
              <li key={`${failure.name}-${index}`}>
                {failure.name}: {failure.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
