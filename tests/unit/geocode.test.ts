import { afterEach, describe, expect, it, vi } from "vitest";
import { addressLine, directionsUrl, geocodeAttempts, parseNominatim } from "@/domain/geo/geocode";
import { geocode, GeocoderUnavailable } from "@/lib/geo/locate";

const address = { street: "Vestergade  1 ", postal_code: "8000", city: "Aarhus C", country: "DK" };

describe("geocodeAttempts (most exact search first)", () => {
  it("tries street address, then postcode + city, then city", () => {
    expect(geocodeAttempts(address)).toEqual([
      { precision: "address", params: { countrycodes: "dk", street: "Vestergade 1", postalcode: "8000", city: "Aarhus C" } },
      { precision: "area", params: { countrycodes: "dk", postalcode: "8000", city: "Aarhus C" } },
      { precision: "area", params: { countrycodes: "dk", city: "Aarhus C" } },
    ]);
  });
  it("only searches the area when the street is missing", () => {
    expect(geocodeAttempts({ ...address, street: null }).map((a) => a.precision)).toEqual(["area", "area"]);
    expect(geocodeAttempts({ ...address, street: null, postal_code: "" })).toEqual([
      { precision: "area", params: { countrycodes: "dk", city: "Aarhus C" } },
    ]);
  });
  it("has nothing to search for without postcode and city", () => {
    expect(geocodeAttempts({ street: "Vestergade 1", postal_code: null, city: " ", country: "DK" })).toEqual([]);
  });
});

describe("parseNominatim", () => {
  it("reads the first hit", () => {
    expect(parseNominatim([{ lat: "56.1572", lon: "10.2107" }, { lat: "1", lon: "1" }])).toEqual({ latitude: 56.1572, longitude: 10.2107 });
  });
  it("returns null for no hit or nonsense", () => {
    expect(parseNominatim([])).toBeNull();
    expect(parseNominatim({ error: "x" })).toBeNull();
    expect(parseNominatim([{ lat: "abc", lon: "1" }])).toBeNull();
    expect(parseNominatim([{ lat: "91", lon: "1" }])).toBeNull();
  });
});

describe("route planning link", () => {
  it("sends only the address", () => {
    expect(addressLine(address)).toBe("Vestergade 1, 8000 Aarhus C, DK");
    expect(directionsUrl(address, null)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Vestergade%201%2C%208000%20Aarhus%20C%2C%20DK",
    );
  });
  it("falls back to the map point", () => {
    expect(directionsUrl({ street: null, postal_code: null, city: null, country: null }, { latitude: 55.5, longitude: 9.4 })).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=55.5%2C9.4",
    );
  });
});

describe("geocode (lookup against a Nominatim service)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("falls back to the area and marks it approximate", { timeout: 10_000 }, async () => {
    vi.stubEnv("GEOCODER_URL", "https://geo.example/");
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(urls.length === 1 ? [] : [{ lat: "56.15", lon: "10.2" }]), { status: 200 });
    });
    expect(await geocode(address)).toEqual({ point: { latitude: 56.15, longitude: 10.2 }, precision: "area" });
    expect(urls).toHaveLength(2);
    expect(urls[0]).toMatch(/^https:\/\/geo\.example\/search\?/);
    expect(new URL(urls[0]).searchParams.get("street")).toBe("Vestergade 1");
    expect(new URL(urls[0]).searchParams.get("format")).toBe("jsonv2");
  });

  it("reports the service as unavailable instead of 'not found'", { timeout: 10_000 }, async () => {
    vi.stubEnv("GEOCODER_URL", "https://geo.example");
    vi.stubGlobal("fetch", async () => new Response("slow down", { status: 429 }));
    await expect(geocode(address)).rejects.toBeInstanceOf(GeocoderUnavailable);
  });

  it("can be turned off", async () => {
    vi.stubEnv("GEOCODER_URL", "off");
    await expect(geocode(address)).rejects.toBeInstanceOf(GeocoderUnavailable);
  });
});
