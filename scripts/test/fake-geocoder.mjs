/**
 * A stand-in for the address search (Nominatim) for tests and local development,
 * so nothing is sent to OpenStreetMap. Knows the towns in the demo data; any
 * other town is "not found". Street addresses get a small fixed offset from the
 * town centre, so customers in the same town do not sit on top of each other.
 *
 *   node scripts/test/fake-geocoder.mjs            (port 54399)
 *   GEOCODER_URL=http://127.0.0.1:54399 npm run geocode
 */
import { createServer } from "node:http";

const towns = {
  "aarhus c": [56.1572, 10.2107], aarhus: [56.1572, 10.2107], aalborg: [57.0488, 9.9217], "odense c": [55.3959, 10.3883],
  odense: [55.3959, 10.3883], herning: [56.1393, 8.9738], næstved: [55.2299, 11.7609], thisted: [56.9552, 8.6943],
  silkeborg: [56.1697, 9.5451], taastrup: [55.6517, 12.2925], esbjerg: [55.4765, 8.4594], kolding: [55.4904, 9.4722],
  københavn: [55.6761, 12.5683], vejle: [55.7093, 9.5357], randers: [56.4607, 10.0364], horsens: [55.8607, 9.8503],
  göteborg: [57.7089, 11.9746], malmö: [55.605, 13.0038], växjö: [56.8777, 14.8091], falun: [60.6065, 15.6355],
  bergen: [60.3913, 5.3221], trondheim: [63.4305, 10.3951], kiel: [54.3233, 10.1228], flensburg: [54.7937, 9.4469],
  amsterdam: [52.3676, 4.9041], rotterdam: [51.9244, 4.4777], groningen: [53.2194, 6.5665], eindhoven: [51.4416, 5.4697],
  antwerpen: [51.2194, 4.4025], gent: [51.0543, 3.7174], "liège": [50.6326, 5.5797], luxembourg: [49.6116, 6.1319],
};

function hash(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
}

const port = Number(process.env.FAKE_GEOCODER_PORT || 54399);
createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const city = (url.searchParams.get("city") ?? "").trim().toLowerCase();
  const street = (url.searchParams.get("street") ?? "").trim().toLowerCase();
  const hit = towns[city];
  let body = [];
  if (url.pathname === "/search" && hit) {
    const h = hash(street);
    const [lat, lon] = street ? [hit[0] + ((h % 100) / 4000), hit[1] + (((h >> 8) % 100) / 2500)] : hit;
    body = [{ lat: lat.toFixed(5), lon: lon.toFixed(5), display_name: city }];
  }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}).listen(port, "127.0.0.1", () => console.log(`Fake geocoder on http://127.0.0.1:${port}`));
