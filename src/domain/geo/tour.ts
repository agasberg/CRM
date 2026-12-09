/**
 * Besøgstur (fase 16): a day's route with several customers.
 * Pure functions, so they can be tested and used in the browser.
 */
import type { GeoPoint } from "./geocode";

/**
 * At most 10 stops: Google Maps takes the last stop as destination and up to
 * 9 stops on the way (in the Google Maps app and on a computer).
 */
export const TOUR_MAX = 10;

export type TourStop = GeoPoint & {
  id: string;
  name: string;
  /** "Kolding · Klasse A" */
  details: string;
  /** "Vestergade 1, 8000 Aarhus, DK", or "" when only the point is known. */
  address: string;
};

/** Straight-line distance in km (haversine). */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total straight-line length of the tour, from `start` when given. */
export function tourLengthKm(stops: GeoPoint[], start?: GeoPoint | null): number {
  const path = start ? [start, ...stops] : stops;
  let km = 0;
  for (let i = 1; i < path.length; i++) km += distanceKm(path[i - 1], path[i]);
  return km;
}

/**
 * A short order for the stops: nearest neighbour, then improved by reversing
 * pieces of the route while that makes it shorter (2-opt). The same
 * improvement is tried on the order the user already has, and the shorter
 * result wins, so the result is never longer than the order given.
 * Starts from `start` (e.g. where the user is now); without it the first stop stays first.
 * With at most 10 stops this takes well under a millisecond.
 */
export function shortestOrder<T extends GeoPoint>(stops: T[], start?: GeoPoint | null): T[] {
  if (stops.length < 3 && !start) return [...stops];
  const nearest = nearestNeighbour(stops, start);
  const candidates = [improve(nearest, start), improve([...stops], start)];
  return tourLengthKm(candidates[0], start) <= tourLengthKm(candidates[1], start) ? candidates[0] : candidates[1];
}

function nearestNeighbour<T extends GeoPoint>(stops: T[], start?: GeoPoint | null): T[] {
  const rest = [...stops];
  const route: T[] = [];
  let here: GeoPoint;
  if (start) here = start;
  else {
    here = rest.shift()!;
    route.push(here as T);
  }
  while (rest.length) {
    let best = 0;
    for (let i = 1; i < rest.length; i++) if (distanceKm(here, rest[i]) < distanceKm(here, rest[best])) best = i;
    here = rest.splice(best, 1)[0];
    route.push(here as T);
  }
  return route;
}

/** 2-opt. The first stop is fixed when there is no start point. */
function improve<T extends GeoPoint>(route: T[], start?: GeoPoint | null): T[] {
  const first = start ? 0 : 1;
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = first; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const candidate = [...route.slice(0, i), ...route.slice(i, j + 1).reverse(), ...route.slice(j + 1)];
        if (tourLengthKm(candidate, start) + 1e-9 < tourLengthKm(route, start)) {
          route = candidate;
          improved = true;
        }
      }
    }
  }
  return route;
}

/**
 * Google Maps route through the stops in this order. No starting point is sent,
 * so the Google Maps app starts from where the phone is. Only the stops'
 * addresses (or points) are sent, and only when the user taps the link.
 */
export function tourUrl(stops: TourStop[]): string {
  const place = (s: TourStop) => s.address || `${s.latitude},${s.longitude}`;
  const list = stops.slice(0, TOUR_MAX);
  if (list.length === 0) return "https://www.google.com/maps/dir/?api=1";
  const destination = place(list[list.length - 1]);
  const waypoints = list.slice(0, -1).map(place);
  const params = [`destination=${encodeURIComponent(destination)}`, "travelmode=driving"];
  if (waypoints.length) params.push(`waypoints=${encodeURIComponent(waypoints.join("|"))}`);
  return `https://www.google.com/maps/dir/?api=1&${params.join("&")}`;
}
