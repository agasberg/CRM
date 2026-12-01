/**
 * Fictional test customers (names, numbers and people are made up).
 * Deterministic: the same seed always gives the same data.
 */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

type Market = "Danmark" | "Benelux" | "Sverige" | "Norge" | "Tyskland";

const parts: Record<Market, { prefix: string[]; suffix: string[]; cities: [string, string][]; streets: string[]; country: string[] }> = {
  Danmark: {
    prefix: ["Nordlys", "Fjordtræ", "Skovbo", "Egelund", "Bøgely", "Kystlinje", "Mølledal", "Strandvej", "Bakkely", "Lyngby Træ", "Vestkyst", "Østjysk", "Søholm", "Granly", "Fyrrelund"],
    suffix: ["A/S", "ApS", "I/S", "A/S", "ApS"],
    cities: [["8000", "Aarhus C"], ["5000", "Odense C"], ["9000", "Aalborg"], ["6000", "Kolding"], ["7400", "Herning"], ["8600", "Silkeborg"], ["4700", "Næstved"], ["6700", "Esbjerg"], ["7700", "Thisted"], ["2630", "Taastrup"]],
    streets: ["Industrivej", "Håndværkervej", "Savværksvej", "Fabriksvej", "Tømrervej", "Erhvervsvej"],
    country: ["Danmark", "DK", "Denmark"],
  },
  Benelux: {
    prefix: ["Houtbouw Noord", "De Eik Kozijnen", "Groenhout", "Van Dalen Trappen", "Meubelmakerij Oost", "Zuidhout", "Bouwcentrum West", "Bois de Liège", "Ardennes Escaliers", "Luxbois", "Kozijnfabriek Delta", "Houthandel Rijn"],
    suffix: ["B.V.", "BV", "NV", "S.A.", "B.V."],
    cities: [["1015 CJ", "Amsterdam"], ["3011 AB", "Rotterdam"], ["5611 AB", "Eindhoven"], ["9711 AA", "Groningen"], ["2000", "Antwerpen"], ["4000", "Liège"], ["9000", "Gent"], ["L-1234", "Luxembourg"]],
    streets: ["Industrieweg", "Houtkade", "Rue de l'Industrie", "Zaagmolenstraat", "Havenweg"],
    country: ["Nederland", "Holland", "Belgium", "België", "Luxembourg"],
  },
  Sverige: {
    prefix: ["Skånsk Trä", "Norrlands Fönster", "Smålandstrappor", "Vänerträ", "Dalamöbler", "Kustsnickeri"],
    suffix: ["AB", "AB", "AB"],
    cities: [["211 34", "Malmö"], ["411 05", "Göteborg"], ["352 30", "Växjö"], ["791 71", "Falun"]],
    streets: ["Industrigatan", "Sågverksvägen", "Hamngatan"],
    country: ["Sverige", "Sweden", "SE"],
  },
  Norge: {
    prefix: ["Vestland Trapp", "Fjellvindu", "Nordtre"],
    suffix: ["AS", "AS"],
    cities: [["5003", "Bergen"], ["7010", "Trondheim"]],
    streets: ["Industriveien", "Sagbruksveien"],
    country: ["Norge", "Norway"],
  },
  Tyskland: {
    prefix: ["Holzfenster Nord", "Treppenbau Kiel", "Möbelwerk Flensburg"],
    suffix: ["GmbH", "GmbH & Co. KG"],
    cities: [["24937", "Flensburg"], ["24103", "Kiel"]],
    streets: ["Industriestraße", "Am Sägewerk"],
    country: ["Deutschland", "Tyskland"],
  },
};

const nouns: Record<Market, string[]> = {
  Danmark: ["Vinduer", "Trapper", "Møbler", "Snedkeri", "Træ", "Interiør", "Byggecenter", "Savværk"],
  Benelux: ["Kozijnen", "Trappen", "Meubelen", "Hout", "Bouw", "Interieur", "Menuiserie", "Escaliers"],
  Sverige: ["Fönster", "Trappor", "Möbler", "Snickeri", "Trävaror", "Bygg"],
  Norge: ["Vinduer", "Trapper", "Møbler", "Snekkeri"],
  Tyskland: ["Fenster", "Treppen", "Möbel", "Holz"],
};

const sectors = ["Windows & doors", "Vinduer", "Kozijnen", "Furniture", "Møbler", "Meubelindustrie", "Stairs", "Trapper", "DIY retail", "Bouwmarkt", "Pallets", "Construction"];
const species = ["Fyr og gran", "Fyr", "Gran", "Redwood/whitewood", "Pine", "Spruce", "Vuren", "Fyr, gran, eg", ""];
const sellers = ["Demo Salgschef", "Kollega Eksempel", "DS", "Ukendt Sælger"];
const comments = ["Interesseret i KD-behandlet fyr", "Ønsker tilbud i Q1", "Har fast leverandør i Sverige", "Mødtes på messen", "Kontakt indkøbschef om rammeaftale", "", "", ""];

export type FakeCustomer = {
  market: Market;
  name: string;
  website: string;
  country: string;
  address: string;
  street: string;
  postal: string;
  city: string;
  registration: string;
  phone: string;
  email: string;
  seller: string;
  sector: string;
  species: string;
  turnover: string | number;
  m3: number | string;
  rating: string;
  production: string;
  frequency: string;
  lastContact: Date | string | null;
  comment: string;
};

export function fakeCustomers(seed: number, perMarket: Partial<Record<Market, number>>): FakeCustomer[] {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const out: FakeCustomer[] = [];
  const used = new Set<string>();
  for (const [market, count] of Object.entries(perMarket) as [Market, number][]) {
    const p = parts[market];
    for (let i = 0; i < count; i++) {
      let name = "";
      for (let tries = 0; tries < 20; tries++) {
        // prefix + trade word + town gives enough variety to avoid accidental duplicates
        const trade = pick(nouns[market]);
        const town = pick(p.cities)[1].split(" ")[0];
        const n = `${pick(p.prefix)} ${trade}${r() < 0.6 ? " " + town : ""} ${pick(p.suffix)}`;
        if (!used.has(n)) { name = n; break; }
      }
      if (!name) continue;
      used.add(name);
      const [postal, city] = pick(p.cities);
      const street = `${pick(p.streets)} ${1 + Math.floor(r() * 120)}`;
      const slug = name.toLowerCase().replace(/[^a-z]+/g, "").slice(0, 16);
      const tld = market === "Benelux" ? "nl" : market === "Sverige" ? "se" : market === "Norge" ? "no" : market === "Tyskland" ? "de" : "dk";
      const daysAgo = Math.floor(r() * 900);
      const last = new Date(Date.UTC(2026, 10, 30) - daysAgo * 86400000);
      out.push({
        market,
        name,
        website: r() < 0.8 ? `www.${slug}.${tld}` : "",
        country: pick(p.country),
        address: `${street}, ${postal} ${city}`,
        street, postal, city,
        registration: r() < 0.75 ? String(10000000 + Math.floor(r() * 89999999)) : "",
        phone: r() < 0.8 ? `+${market === "Benelux" ? "31" : market === "Sverige" ? "46" : market === "Norge" ? "47" : market === "Tyskland" ? "49" : "45"} ${Math.floor(10000000 + r() * 89999999)}` : "",
        email: r() < 0.7 ? `info@${slug}.${tld}` : "",
        seller: pick(sellers),
        sector: pick(sectors),
        species: pick(species),
        turnover: r() < 0.6 ? (market === "Danmark" ? `${Math.round(5 + r() * 200)} mio. kr.` : `€ ${(1 + r() * 40).toFixed(1).replace(".", ",")} mio`) : "",
        m3: r() < 0.7 ? Math.round(100 + r() * 8000) : "",
        rating: pick(["A", "B", "C", "B", "C", "A-kunde", ""]),
        production: pick(["Own production", "Egen produktion", "Buys from suppliers", "Køber hos konkurrent", ""]),
        frequency: pick(["4 per year", "2 per year", "1 per year", ""]),
        lastContact: r() < 0.75 ? (r() < 0.8 ? last : `${String(last.getUTCDate()).padStart(2, "0")}-${String(last.getUTCMonth() + 1).padStart(2, "0")}-${last.getUTCFullYear()}`) : null,
        comment: pick(comments),
      });
    }
  }
  return out;
}
