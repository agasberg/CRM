/**
 * The customer map (Kort). Change the map pictures here or with the
 * environment variables in .env.example (rebuild after changing them).
 */
export const mapConfig = {
  /**
   * Map pictures (tiles). The default is OpenStreetMap's own server, which is
   * free for light use. If the map is used a lot, switch to a paid provider in
   * the EU (e.g. MapTiler) by setting NEXT_PUBLIC_MAP_TILE_URL.
   */
  tileUrl: process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  /** Credit line the tile provider requires on the map. */
  attribution:
    process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  /** Where the map starts when no customer has a location yet: the middle of Denmark. */
  center: [56.0, 10.5] as [number, number],
  zoom: 7,
  /** Closest zoom when fitting all customers in view (stops zooming into one street). */
  maxFitZoom: 12,
  /** Most customers shown at once. */
  maxCustomers: 5000,
} as const;
