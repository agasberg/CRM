# Fase 13: kunderne på et kort

Nyt menupunkt **Kort** viser kunderne som prikker på et kort (OpenStreetMap). Det findes både på computer og telefon. Systemet kører stadig kun lokalt.

## Sådan virker det
- **Én prik pr. kunde.** Farven viser besøgsstatus, med de samme farver som i kundelisten:

  | Prik | Betyder |
  |---|---|
  | Rød | Forfalden |
  | Rød ring (hvid i midten) | Aldrig besøgt |
  | Orange | Snart |
  | Grøn | I orden |
  | Grå | Ingen faste besøg / intet besøg |
  | Stiplet kant | Omtrentlig placering: kun postnummer/by blev fundet |

- **Klik på en prik:** man ser navn, by, klasse, kundeansvarlig, besøgsstatus og næste besøg, med links til **Åbn kundekort** og **Rutevejledning**.
  - Rutevejledningen åbner Google Maps (appen på telefonen) med kundens adresse.
  - Kun den ene adresse sendes, og kun når man selv trykker.
- **Samme filtre som kundelisten:** søgning, ansvarlig, klasse, status, marked, besøg og koncern.
  - **Vis på kort** på kundelisten åbner kortet med de samme filtre.
  - **Vis som liste** går den anden vej.
  - En gemt visning kan altså også bruges på kortet.
- **Kundekortet:**
  - Linket **Vis på kort** åbner kortet med kunden i midten.
  - Kan adressen ikke findes, står der "Adressen kunne ikke findes på kortet".
- **Vis min position** viser, hvor man selv er. Det er praktisk på telefonen for at se kunder i nærheden. Browseren spørger først om lov.
- **Under kortet** står de kunder, der ikke er på kortet: "adressen blev ikke fundet" står øverst, derefter "ikke slået op endnu" og "ingen adresse". Ret adressen på kundekortet, så kommer kunden på kortet.

## Hvordan kunderne kommer på kortet
- Adressen slås op hos OpenStreetMaps adressesøgning (Nominatim), og punktet gemmes. Det sker:
  1. **lige efter, at en kunde er oprettet eller rettet.** Det tager et sekund og forsinker ikke gemningen.
  2. **hver nat** for alle kunder, der mangler (fx efter en import). Natkørslen bruger GitHub Actions ligesom backuppen og er slået til sammen med den.
  3. **med knappen "Find placeringer nu"** på kortet. Hvert tryk slår 20 kunder op. Brugere med kun læseadgang ser ikke knappen.
  4. **fra en computer:** `npm run geocode` slår alle op, med cirka et sekund pr. kunde.
- Adressen søges så præcist som muligt: først gade + postnr. + by, ellers postnr. + by, ellers kun by. De to sidste vises som *omtrentlige*.
- **Når adressen ændres**, bruges det gamle punkt ikke længere. Kunden slås op igen.
- At finde et punkt ændrer ikke kunden. Det står derfor ikke i ændringsloggen og ændrer ikke "senest ændret".

## Data og GDPR
- **Kun adressen sendes** (gade, postnr., by og land). Kundens navn og andre data sendes ikke.
- Adressesøgningen drives af OpenStreetMap Foundation (UK, der har EU-tilstrækkelighedsafgørelse). Firmaadresser er sjældent personoplysninger. For enkeltmandsvirksomheder kan de være det; se `docs/gdpr.md`.
- **Selve kortet** (billederne) hentes fra OpenStreetMaps server direkte i brugerens browser. Serveren ser brugerens IP-adresse og hvilket område, der vises, men ingen kundedata.
- OpenStreetMaps gratis servere er til let brug. Et internt CRM med få brugere er fint.
  - Bliver kortet brugt meget, kan man skifte til en betalt EU-udbyder, fx MapTiler (Schweiz/EU), uden kodeændringer: sæt `NEXT_PUBLIC_MAP_TILE_URL` og `NEXT_PUBLIC_MAP_ATTRIBUTION` i Vercel og byg igen.
  - Adressesøgningen kan på samme måde flyttes med `GEOCODER_URL`.
- Sæt gerne `GEOCODER_EMAIL` til en fælles IT-adresse. OpenStreetMap beder om en kontaktadresse ved opslag.

## Sådan tester du
1. `npm run db:start`, og læg den nye migration ind: `npx supabase migration up`.
2. Lokalt kan OpenStreetMap ikke bruges i testmiljøet. Start derfor stand-in'en for adressesøgningen og placér demo-kunderne:
   ```bash
   node scripts/test/fake-geocoder.mjs
   ```
   ```bash
   GEOCODER_URL=http://127.0.0.1:54399 npm run geocode
   ```
   På jeres rigtige server skal I ikke gøre noget: der bruges OpenStreetMap.
3. Start appen med samme `GEOCODER_URL`, og log ind.
4. **Kort** i menuen: prikkerne er farvet efter besøgsstatus. Klik på en prik, og prøv **Åbn kundekort** og **Rutevejledning**.
5. Vælg **Klasse A** i filtrene: kun A-kunder vises. **Vis som liste** viser de samme kunder i listen.
6. Opret en kunde med adresse i Kolding. Efter et øjeblik viser kundekortet **Vis på kort**.
7. Ret byen til "Ukendtby": kundekortet siger "Adressen kunne ikke findes på kortet", og kunden står under kortet.
8. På telefonen: **Kort** er i bundmenuen. Prøv **Vis min position**.

Automatiske tests:
- `tests/unit/geocode.test.ts`: søgerækkefølge, svar fra adressesøgningen, fejl og rutelink.
- `tests/db/map.test.ts`: punktet følger adressen, ingen ændringslog og adgangsregler.
- `tests/e2e/map.spec.ts`: hele forløbet på computer og telefon.

## Kendte mangler
- **Prikker i samme by kan ligge oven i hinanden**, når man zoomer langt ud. Zoom ind, eller filtrér. Samling af prikker i klynger kan tilføjes, hvis det bliver et problem.
- **Rutevejledningen planlægger ikke en tur med flere kunder.** Den viser vej til én kunde ad gangen.
- **Et forkert punkt kan ikke flyttes med hånden.** Ret adressen i stedet.
- **Opslaget for nye og rettede kunder kører på Vercel.** Hvis OpenStreetMap ikke svarer, tager natkørslen kunden.
