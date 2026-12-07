import "server-only";

/**
 * Google Places API (New) — Text Search. Server-only; key in GOOGLE_PLACES_API_KEY.
 * Privacy: only the search terms plus the device position (~100 m) or the city are sent — never saved home/work addresses.
 * Results are shown with Google attribution and are not stored.
 */
export type PlaceResult = {
  name: string; address: string | null; rating: number | null; ratings: number | null;
  openNow: boolean | null; price: 1 | 2 | 3 | 4 | null; mapsUrl: string; phone: string | null; website: string | null;
};

const FIELDS = [
  "places.displayName", "places.formattedAddress", "places.googleMapsUri", "places.rating", "places.userRatingCount",
  "places.currentOpeningHours.openNow", "places.priceLevel", "places.nationalPhoneNumber", "places.websiteUri",
].join(",");
const PRICE: Record<string, PlaceResult["price"]> = { PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };

const httpsUrl = (v: unknown, hosts?: RegExp) => {
  if (typeof v !== "string") return null;
  try { const u = new URL(v); return u.protocol === "https:" && (!hosts || hosts.test(u.hostname)) ? u.toString() : null; } catch { return null; }
};
const txt = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, max) : "";

export function placesConfigured() { return Boolean(process.env.GOOGLE_PLACES_API_KEY); }

export async function searchPlaces(input: { query: string; near: { lat: number; lng: number } | null; city: string | null; kind: "restaurant" | "lodging" }): Promise<PlaceResult[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return [];
  const query = txt(input.query, 80);
  if (!query) return [];
  const textQuery = input.near ? query : input.city ? `${query} em ${txt(input.city, 60)}` : query;
  const body: Record<string, unknown> = {
    textQuery, languageCode: "pt-BR", regionCode: "BR", maxResultCount: 5,
    includedType: input.kind === "lodging" ? "lodging" : "restaurant",
  };
  if (input.near) body.locationBias = { circle: { center: { latitude: input.near.lat, longitude: input.near.lng }, radius: 3000 } };
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) { console.error("[places] search failed", { status: res.status }); return []; }
    const data = await res.json() as { places?: Record<string, unknown>[] };
    return (data.places ?? []).slice(0, 5).flatMap(p => {
      const name = txt((p.displayName as { text?: string } | undefined)?.text, 80);
      const mapsUrl = httpsUrl(p.googleMapsUri, /(^|\.)google\.[a-z.]+$|(^|\.)goo\.gl$/);
      if (!name || !mapsUrl) return [];
      const rating = typeof p.rating === "number" && p.rating >= 0 && p.rating <= 5 ? Math.round(p.rating * 10) / 10 : null;
      const ratings = typeof p.userRatingCount === "number" && p.userRatingCount >= 0 ? Math.round(p.userRatingCount) : null;
      const openNow = typeof (p.currentOpeningHours as { openNow?: unknown } | undefined)?.openNow === "boolean" ? (p.currentOpeningHours as { openNow: boolean }).openNow : null;
      const phone = txt(p.nationalPhoneNumber, 30).replace(/[^\d+() -]/g, "") || null;
      return [{ name, address: txt(p.formattedAddress, 160) || null, rating, ratings, openNow, price: PRICE[String(p.priceLevel)] ?? null, mapsUrl, phone, website: httpsUrl(p.websiteUri) }];
    });
  } catch {
    console.error("[places] search unavailable");
    return [];
  }
}
