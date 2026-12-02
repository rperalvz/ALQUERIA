import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BookingPanel, BookingPanelFallback } from "@/components/booking/booking-panel";
import { HouseInfo } from "@/components/house/house-info";
import { PhotoGallery } from "@/components/house/photo-gallery";
import { ReviewsSection } from "@/components/house/reviews-section";
import { getSupabaseEnv } from "@/lib/env";
import { isValidHouseId } from "@/lib/houses/detail";
import { loadHouse } from "@/lib/houses/load";
import { fetchDisplayNames, fetchHouseReviews } from "@/lib/houses/queries";
import { attachAuthorNames, lookupName } from "@/lib/reviews/reviews";
import { createClient } from "@/lib/supabase/server";

type HouseDetailProps = Readonly<{
  params: Promise<{ id: string }>;
}>;

/**
 * Contenido de la ficha. Lee `params` y cookies, así que debe renderizarse
 * dentro de un `<Suspense>` (cacheComponents).
 */
export async function HouseDetailView({ params }: HouseDetailProps) {
  const { id } = await params;
  if (!isValidHouseId(id)) {
    notFound();
  }
  const supabase = await createClient();

  const [result, reviewsResult] = await Promise.all([loadHouse(id), fetchHouseReviews(supabase, id)]);

  if (result.status === "not_found") {
    notFound();
  }
  if (result.status === "error") {
    return (
      <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
        No hemos podido cargar esta casa. Inténtalo de nuevo en unos minutos.
      </p>
    );
  }

  const { house } = result;
  const reviews = reviewsResult.status === "ok" ? reviewsResult.reviews : null;
  const names = await fetchDisplayNames(supabase, [
    house.hostId,
    ...(reviews ?? []).map((review) => review.guestId),
  ]);
  const { url: supabaseUrl } = getSupabaseEnv();

  return (
    <div className="flex flex-col gap-8">
      <PhotoGallery title={house.title} photoPaths={house.photoPaths} supabaseUrl={supabaseUrl} />
      <HouseInfo house={house} hostName={lookupName(names, house.hostId)} />
      <Suspense fallback={<BookingPanelFallback />}>
        <BookingPanel house={house} />
      </Suspense>
      <ReviewsSection reviews={reviews === null ? null : attachAuthorNames(reviews, names)} />
    </div>
  );
}
