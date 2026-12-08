# Fase 8: status

Koncernstruktur og kobling til Business Central. Systemet kører stadig kun lokalt.

## Koncerner

- En kunde kan have et **moderselskab** (Rediger → *Moderselskab (koncern)*). Der kan være flere niveauer, fx holding → datter → datterdatter.
- Databasen afviser, at en kunde bliver moderselskab for sig selv, både direkte og via et datterselskab. Listen over mulige moderselskaber viser heller ikke kundens egne datterselskaber.
- **Kundekortet**:
  - Et datterselskab viser "Del af koncern: <moderselskab>" (link) øverst.
  - Et moderselskab viser "Moderselskab med N datterselskaber".
  - Den nye fane **Koncern** findes på alle kunder i en koncern og viser:
    - *Koncernen samlet:* antal selskaber, salg 12/24/36 mdr., købt m³, årligt potentiale, potentiale i m³ og åbne salgsmuligheder. Beløb lægges sammen pr. valuta og omregnes ikke.
    - *Selskaber i koncernen:* hele træet med klasse, ansvarlig, besøgsstatus, salg og m³. Den aktuelle kunde er fremhævet.
  - Stamdata viser *BC-kundenummer* og *Moderselskab*.
- **Kundelisten**: under navnet står "Koncern: <moderselskab>" eller "Moderselskab · N datterselskaber". Det nye filter *Koncern* viser hele koncernen (alle niveauer).
- **Excel-eksporten** har kolonnerne *BC-kundenummer* og *Moderselskab*.
- **Mødeforberedelsen** viser "Del af koncern".
- Slettes et moderselskab, beholdes datterselskaberne. De bliver selvstændige kunder, når moderselskabet slettes endeligt fra papirkurven.

## Business Central

- Nyt felt på kunden: **BC-kundenummer**. Det skal være unikt blandt kunder, der ikke er slettet.
- **Natlig kørsel** (`npm run bc:sync`, GitHub-jobbet *business-central*):
  - henter kunder, fakturaer og kreditnotaer fra Business Central (kun læsning)
  - beregner salg 12/24/36 mdr. og købte m³ 12 mdr.
  - opdaterer kun de kunder, hvis tal har ændret sig, så ændringsloggen ikke fyldes op
  - kobler en kunde uden BC-kundenummer automatisk via det interne kundenummer og husker koblingen
- **Indstillinger → Business Central** (kun admin) viser:
  - de 10 seneste kørsler med status
  - kunder i Business Central med salg, som ikke er koblet til en kunde i CRM
  - advarsler, fx en faktura i en anden valuta end kundens
- Kundekortet viser "Opdateret pr. <dato> (fra Business Central)".
- Opsætning og fejlsøgning: [business-central.md](business-central.md).

## Sådan tester du

1. **Koncern:**
   - Opret "Test Holding", og opret derefter "Test Datter" med *Moderselskab* = Test Holding.
   - Åbn fanen *Koncern*.
   - Gå til Kunder, og vælg filteret *Koncern* = Test Holding.
2. **Løkke:** Rediger Test Holding. Test Datter står ikke på listen over mulige moderselskaber.
3. **Business Central uden Business Central:**
   - Skriv BC-kundenummer `10000` på en kunde og `10100` på en anden.
   - Kør `npm run bc:sync -- --file tests/fixtures/bc-sample.json`.
   - Se salget på kunderne og loggen under *Indstillinger → Business Central*.
   - Kør samme kommando igen. Nu står der "Opdateret: 0".

Automatiske tests: `npm test` (184 unit- og databasetests) og `npx playwright test` (32 browsertests på computer og mobil).

## Kendte begrænsninger

- **Import** fra Excel kender ikke kolonnen *BC-kundenummer* endnu. Den natlige kørsel kobler i stedet automatisk via det interne kundenummer.
- **Kun ét firma** i Business Central pr. kørsel.
- **Ingen omregning** mellem valutaer, heller ikke i koncernens summer.
- Koncernen bruges ikke i rettigheder: alle kan se alle kunder som før.
- Kørslen kræver de oplysninger, der står i business-central.md: tenant, miljø, firma, app-registrering med secret og enhedskoden for m³.
