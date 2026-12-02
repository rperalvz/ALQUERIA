/**
 * Datos de prueba: un anfitrión, un inquilino y las casas del anfitrión.
 *
 * Los IDs de las casas son fijos para que el seed haga upsert y sea
 * idempotente. Las fotos son archivos de `supabase/seed/photos/` (créditos en
 * `supabase/seed/photos/CREDITS.md`); se suben a `<house_id>/<n>.webp` en el
 * orden de la lista (n = position, desde 0).
 *
 * Las contraseñas NO están aquí: se leen de `.env.local`
 * (SEED_HOST_PASSWORD, SEED_GUEST_PASSWORD).
 */
import type { SeedHouse, SeedUser } from "./schema.mts";

export const SEED_HOST: SeedUser = {
  email: "anfitrion@alqueria.test",
  fullName: "Carmen Ruiz Ortega",
  role: "host",
};

export const SEED_GUEST: SeedUser = {
  email: "inquilino@alqueria.test",
  fullName: "Javier Morales Díaz",
  role: "guest",
};

export const SEED_USERS: readonly SeedUser[] = [SEED_HOST, SEED_GUEST];

export const SEED_HOUSES: readonly SeedHouse[] = [
  {
    id: "c4ec8be2-c45f-4d60-b27d-e8b876084910",
    slug: "cangas-de-onis",
    title: "Casona de piedra con vistas a los Picos de Europa",
    description:
      "Casona asturiana de piedra y madera a las afueras de Cangas de Onís, " +
      "rodeada de prados y castaños. Salón con chimenea, cocina equipada y " +
      "un amplio jardín vallado donde las mascotas son bienvenidas. A veinte " +
      "minutos de los Lagos de Covadonga.",
    province: "Asturias",
    pricePerNight: 120,
    maxGuests: 6,
    bedrooms: 3,
    petsAllowed: true,
    hasPool: false,
    hasWifi: true,
    photos: ["cangas-de-onis-0.webp", "cangas-de-onis-1.webp", "cangas-de-onis-2.webp"],
  },
  {
    id: "d9084d1a-da7e-4670-97d4-fceca8f3df00",
    slug: "valle-del-pas",
    title: "Cabaña pasiega en el valle del Pas",
    description:
      "Cabaña tradicional de piedra con tejado de lastra en plena montaña " +
      "pasiega. Sin wifi ni cobertura estable: ideal para desconectar entre " +
      "prados, vacas y rutas a pie. Estufa de leña y porche con vistas al valle.",
    province: "Cantabria",
    pricePerNight: 85,
    maxGuests: 4,
    bedrooms: 2,
    petsAllowed: true,
    hasPool: false,
    hasWifi: false,
    photos: ["valle-del-pas-0.webp", "valle-del-pas-1.webp"],
  },
  {
    id: "f99dd135-6802-4690-8f54-f568dbd07ae8",
    slug: "guadix",
    title: "Casa cueva encalada en Guadix",
    description:
      "Auténtica casa cueva excavada en la arcilla, con temperatura estable " +
      "de unos 20 °C todo el año. Dos dormitorios, salón abovedado y terraza " +
      "con vistas al barrio de cuevas y a Sierra Nevada.",
    province: "Granada",
    pricePerNight: 70,
    maxGuests: 4,
    bedrooms: 2,
    petsAllowed: false,
    hasPool: false,
    hasWifi: true,
    photos: ["guadix-0.webp", "guadix-1.webp"],
  },
  {
    id: "1f492c0b-41dc-42d3-a1aa-33f942243a24",
    slug: "axarquia",
    title: "Cortijo con piscina en la Axarquía",
    description:
      "Cortijo andaluz blanco entre olivos y almendros, a media hora de las " +
      "playas de Nerja. Cinco dormitorios, piscina privada con solárium, " +
      "barbacoa y porche para comer al aire libre. Se admiten mascotas.",
    province: "Málaga",
    pricePerNight: 240,
    maxGuests: 10,
    bedrooms: 5,
    petsAllowed: true,
    hasPool: true,
    hasWifi: true,
    photos: ["axarquia-0.webp", "axarquia-1.webp"],
  },
  {
    id: "810cd96f-c5c3-4d58-bcd8-787afa31d9bd",
    slug: "emporda",
    title: "Masía restaurada en el Empordà",
    description:
      "Masía catalana del siglo XVIII restaurada con mimo, entre campos de " +
      "cereal y a quince minutos de la Costa Brava. Piscina, jardín con " +
      "olivos centenarios y una gran cocina de piedra para grupos.",
    province: "Girona",
    pricePerNight: 195,
    maxGuests: 8,
    bedrooms: 4,
    petsAllowed: false,
    hasPool: true,
    hasWifi: true,
    photos: ["emporda-0.webp", "emporda-1.webp"],
  },
  {
    id: "f6eb4baa-d138-4540-823c-19956308bd60",
    slug: "valle-del-jerte",
    title: "Casa entre cerezos en el Valle del Jerte",
    description:
      "Casa de piedra en un pueblo del Valle del Jerte, perfecta para ver la " +
      "floración de los cerezos en primavera. Cerca de gargantas y pozas de " +
      "agua cristalina. Patio con huerto y mascotas bienvenidas.",
    province: "Cáceres",
    pricePerNight: 75.5,
    maxGuests: 5,
    bedrooms: 2,
    petsAllowed: true,
    hasPool: false,
    hasWifi: true,
    photos: ["valle-del-jerte-0.webp", "valle-del-jerte-1.webp"],
  },
  {
    id: "68eb9664-886d-43cb-b6c2-8dd6fa44e1ce",
    slug: "albarracin",
    title: "Casita de pueblo en Albarracín",
    description:
      "Pequeña casa de vigas de madera y paredes de yeso rojizo en el casco " +
      "histórico de Albarracín. Un dormitorio con cama de matrimonio, ideal " +
      "para una escapada en pareja. Sin wifi.",
    province: "Teruel",
    pricePerNight: 55,
    maxGuests: 2,
    bedrooms: 1,
    petsAllowed: false,
    hasPool: false,
    hasWifi: false,
    photos: ["albarracin-0.webp", "albarracin-1.webp"],
  },
  {
    id: "cc0c5610-1331-423d-a3aa-99643de7175c",
    slug: "huerta-valenciana",
    title: "Alquería entre naranjos",
    description:
      "Alquería valenciana tradicional en mitad de la huerta, rodeada de " +
      "naranjos y a diez minutos de la Albufera. Piscina, terraza con " +
      "paellero y bicicletas para recorrer los caminos de la huerta.",
    province: "Valencia",
    pricePerNight: 150,
    maxGuests: 6,
    bedrooms: 3,
    petsAllowed: true,
    hasPool: true,
    hasWifi: true,
    photos: ["huerta-valenciana-0.webp", "huerta-valenciana-1.webp"],
  },
  {
    id: "bde7c83f-8279-49a5-8c08-71824f6f2e6a",
    slug: "baztan",
    title: "Borda pirenaica en el valle de Baztán",
    description:
      "Borda navarra de piedra y contraventanas rojas entre hayedos y " +
      "prados. Tres dormitorios, chimenea y un gran prado para los perros. " +
      "Punto de partida de rutas por el Pirineo y la selva de Irati.",
    province: "Navarra",
    pricePerNight: 110,
    maxGuests: 7,
    bedrooms: 3,
    petsAllowed: true,
    hasPool: false,
    hasWifi: true,
    photos: ["baztan-0.webp", "baztan-1.webp"],
  },
];
