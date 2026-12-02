import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HouseInfo } from "@/components/house/house-info";
import { PhotoGallery } from "@/components/house/photo-gallery";
import { ReviewsSection } from "@/components/house/reviews-section";
import type { HouseDetail } from "@/lib/houses/detail";
import type { ReviewView } from "@/lib/reviews/reviews";

const SUPABASE = "https://abc.supabase.co";

const house: HouseDetail = {
  id: "h1",
  hostId: "u1",
  title: "Casa del Olivo",
  description: "Una casa tranquila.",
  province: "Teruel",
  pricePerNight: 95,
  maxGuests: 6,
  bedrooms: 3,
  petsAllowed: true,
  hasPool: false,
  hasWifi: true,
  photoPaths: [],
};

const review = (over: Partial<ReviewView>): ReviewView => ({
  id: "r1",
  guestId: "g1",
  rating: 4,
  comment: "Muy bien",
  createdAt: "2026-11-20T09:30:00+00:00",
  authorName: "Ana",
  ...over,
});

describe("PhotoGallery", () => {
  it("sin fotos muestra la imagen genérica, accesible", () => {
    const html = renderToStaticMarkup(
      <PhotoGallery title="Casa del Olivo" photoPaths={[]} supabaseUrl={SUPABASE} />,
    );
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Casa del Olivo: sin fotos"/);
    expect(html).not.toContain(">Sin fotos<");
    expect(html).not.toContain("<img");
  });

  it("muestra las fotos en el orden recibido, con alt descriptivo y miniaturas", () => {
    const html = renderToStaticMarkup(
      <PhotoGallery title="Casa" photoPaths={["h1/0.webp", "h1/1.webp"]} supabaseUrl={SUPABASE} />,
    );
    expect(html.indexOf("h1/0.webp")).toBeLessThan(html.indexOf("h1/1.webp"));
    expect(html).toContain("Casa: foto 1 de 2");
    expect(html).toContain('href="#foto-2"');
  });

  it("con una sola foto no pinta miniaturas", () => {
    const html = renderToStaticMarkup(
      <PhotoGallery title="Casa" photoPaths={["h1/0.webp"]} supabaseUrl={SUPABASE} />,
    );
    expect(html).not.toContain("Miniaturas");
  });
});

describe("HouseInfo", () => {
  it("muestra datos, servicios y anfitrión", () => {
    const html = renderToStaticMarkup(<HouseInfo house={house} hostName="Marta" />);
    expect(html).toContain("Casa del Olivo");
    expect(html).toContain("Teruel");
    expect(html).toContain("Hasta 6 personas");
    expect(html).toContain("3 dormitorios");
    expect(html).toContain("Mascotas");
    expect(html).toContain("Wifi");
    expect(html).not.toContain("Piscina");
    expect(html).toContain("Anfitrión: Marta");
  });

  it("omite el anfitrión si no se conoce", () => {
    const html = renderToStaticMarkup(<HouseInfo house={house} hostName={null} />);
    expect(html).not.toContain("Anfitrión");
  });
});

describe("ReviewsSection", () => {
  it("sin valoraciones muestra un estado vacío", () => {
    const html = renderToStaticMarkup(<ReviewsSection reviews={[]} />);
    expect(html).toContain("todavía no tiene valoraciones");
  });

  it("si no se pudieron leer muestra un error, no el estado vacío", () => {
    const html = renderToStaticMarkup(<ReviewsSection reviews={null} />);
    expect(html).toContain("No hemos podido cargar las valoraciones");
    expect(html).not.toContain("todavía no tiene valoraciones");
  });

  it("muestra media, número, distribución, autor, nota, comentario y fecha", () => {
    const html = renderToStaticMarkup(
      <ReviewsSection
        reviews={[review({}), review({ id: "r2", rating: 5, authorName: "Luis", comment: "Perfecta" })]}
      />,
    );
    expect(html).toContain("4,5");
    expect(html).toContain("2 valoraciones");
    expect(html).toContain("Distribución de notas");
    expect(html).toContain("Ana");
    expect(html).toContain("Luis");
    expect(html).toContain("Muy bien");
    expect(html).toContain("20 nov 2026");
    expect(html).toContain("4 estrellas de 5");
  });

  it("no pinta un párrafo vacío si el comentario está vacío", () => {
    const withComment = renderToStaticMarkup(<ReviewsSection reviews={[review({})]} />);
    const withoutComment = renderToStaticMarkup(
      <ReviewsSection reviews={[review({ comment: "" })]} />,
    );
    expect(withComment).toContain("whitespace-pre-line");
    expect(withoutComment).not.toContain("whitespace-pre-line");
  });
});
