/**
 * Turning a customer's address into a point on the map (geocoding).
 *
 * The lookup uses a Nominatim service (OpenStreetMap's address search). By
 * default the public one at nominatim.openstreetmap.org; GEOCODER_URL can point
 * to another Nominatim-compatible service. The public service allows at most
 * one lookup per second, so lookups are done one at a time (see src/lib/geo).
 *
 * Each address is tried from most to least exact:
 *   1. street + postcode + city   → precision "address"
 *   2. postcode + city            → precision "area" (shown as approximate)
 *   3. city                       → precision "area"
 */

export type AddressParts = {
  street: string | null;
  postal_code: string | null;
  city: string | null;
  /** ISO country code, e.g. "DK". */
  country: string | null;
};

export type Precision = "address" | "area";

export type GeocodeAttempt = { precision: Precision; params: Record<string, string> };

export type GeoPoint = { latitude: number; longitude: number };

function clean(v: string | null | undefined): string {
  return (v ?? "").replace(/\s+/g, " ").trim();
}

/** The searches to try for an address, most exact first. Empty when there is nothing to search for. */
export function geocodeAttempts(address: AddressParts): GeocodeAttempt[] {
  const street = clean(address.street);
  const postalcode = clean(address.postal_code);
  const city = clean(address.city);
  const country = clean(address.country).toLowerCase();
  const base: Record<string, string> = country ? { countrycodes: country } : {};
  const attempts: GeocodeAttempt[] = [];
  const add = (precision: Precision, params: Record<string, string>) => {
    const p = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== ""));
    if (!attempts.some((a) => JSON.stringify(a.params) === JSON.stringify({ ...base, ...p }))) {
      attempts.push({ precision, params: { ...base, ...p } });
    }
  };
  if (street && (postalcode || city)) add("address", { street, postalcode, city });
  if (postalcode || city) add("area", { postalcode, city });
  if (postalcode && city) add("area", { city });
  return attempts;
}

/** The first usable point in a Nominatim answer (format=jsonv2), or null. */
export function parseNominatim(body: unknown): GeoPoint | null {
  if (!Array.isArray(body) || body.length === 0) return null;
  const first = body[0] as { lat?: unknown; lon?: unknown };
  const latitude = Number(first.lat);
  const longitude = Number(first.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

/** The address as one line, for route planning ("Vestergade 1, 8000 Aarhus, DK"). */
export function addressLine(address: AddressParts): string {
  const town = [clean(address.postal_code), clean(address.city)].filter(Boolean).join(" ");
  return [clean(address.street), town, clean(address.country)].filter(Boolean).join(", ");
}

/**
 * Link that opens route planning to the customer in Google Maps (the app on a
 * phone). Only this one address is sent, and only when the user taps it.
 */
export function directionsUrl(address: AddressParts, point: GeoPoint | null): string {
  const line = addressLine(address);
  const destination = line || (point ? `${point.latitude},${point.longitude}` : "");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}
