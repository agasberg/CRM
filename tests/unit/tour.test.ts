/** Fase 16: besøgstur – order, length and the Google Maps link. */
import { describe, expect, it } from "vitest";
import { distanceKm, shortestOrder, TOUR_MAX, tourLengthKm, tourUrl, type TourStop } from "@/domain/geo/tour";

const stop = (id: string, latitude: number, longitude: number, address = ""): TourStop => ({ id, name: id, details: "", address, latitude, longitude });
const aarhus = stop("Aarhus", 56.15, 10.2);
const horsens = stop("Horsens", 55.86, 9.85);
const vejle = stop("Vejle", 55.71, 9.53);
const kolding = stop("Kolding", 55.49, 9.47);
const odense = stop("Odense", 55.4, 10.39);
const esbjerg = { latitude: 55.47, longitude: 8.45 };

describe("distances", () => {
  it("measures in km in a straight line", () => {
    expect(distanceKm(aarhus, aarhus)).toBe(0);
    expect(Math.round(distanceKm(aarhus, odense))).toBe(84);
    expect(tourLengthKm([])).toBe(0);
    expect(tourLengthKm([aarhus, odense], esbjerg)).toBeCloseTo(distanceKm(esbjerg, aarhus) + distanceKm(aarhus, odense));
  });
});

describe("shortest order", () => {
  const mixed = [aarhus, odense, horsens, kolding, vejle];
  it("keeps the first stop first and finds the short way through the rest", () => {
    const order = shortestOrder(mixed);
    expect(order.map((s) => s.id)).toEqual(["Aarhus", "Horsens", "Vejle", "Kolding", "Odense"]);
    expect(tourLengthKm(order)).toBeLessThan(tourLengthKm(mixed));
  });
  it("starts from where the user is", () => {
    expect(shortestOrder(mixed, esbjerg)[0].id).toBe("Kolding");
  });
  it("is never longer than the order it was given", () => {
    for (let n = 0; n < 20; n++) {
      const random = Array.from({ length: TOUR_MAX }, (_, i) => stop(`s${i}`, 54.8 + Math.sin(n * 7 + i * 13) * 1.5 + 1.5, 8.5 + Math.cos(n * 3 + i * 5) * 2 + 2));
      expect(tourLengthKm(shortestOrder(random))).toBeLessThanOrEqual(tourLengthKm(random) + 1e-9);
      expect(new Set(shortestOrder(random).map((s) => s.id)).size).toBe(TOUR_MAX);
    }
  });
  it("leaves one or two stops alone", () => {
    expect(shortestOrder([odense, aarhus]).map((s) => s.id)).toEqual(["Odense", "Aarhus"]);
    expect(shortestOrder([])).toEqual([]);
  });
});

describe("the Google Maps link", () => {
  it("goes through the stops in order and ends at the last one", () => {
    const url = new URL(tourUrl([stop("a", 55.49, 9.47, "Kortvej 1, 6000 Kolding, DK"), vejle, stop("c", 56.15, 10.2, "Havnegade 12, 8000 Aarhus, DK")]));
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
    expect(url.searchParams.get("api")).toBe("1");
    expect(url.searchParams.get("destination")).toBe("Havnegade 12, 8000 Aarhus, DK");
    expect(url.searchParams.get("waypoints")).toBe("Kortvej 1, 6000 Kolding, DK|55.71,9.53");
    expect(url.searchParams.get("origin")).toBeNull(); // starts where the phone is
  });
  it("has no waypoints for one stop and never more than nine", () => {
    expect(new URL(tourUrl([kolding])).searchParams.get("waypoints")).toBeNull();
    const many = Array.from({ length: 14 }, (_, i) => stop(`s${i}`, 55 + i / 10, 9));
    expect(new URL(tourUrl(many)).searchParams.get("waypoints")!.split("|")).toHaveLength(TOUR_MAX - 1);
  });
});
