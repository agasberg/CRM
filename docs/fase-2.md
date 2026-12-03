# Fase 2: status

## Hvad er lavet

**Nye felter på kundekortet**
- *CVR / reg.nr.*: 8 cifre kræves kun for danske kunder. Udenlandske numre (KvK, KBO osv.) gemmes uden mellemrum og punktummer. Nummeret er unikt pr. land.
- *Træsorter* (Fyr, Gran), *Årligt potentiale* (beløb + valuta), *Potentiale i m³* og *Kundens omsætning* (beløb + valuta).
- *Vores salg til kunden* for rullende 12, 24 og 36 måneder (beløb + valuta + "opdateret pr."). Det gemmes også, om tallene er indtastet, importeret eller (senere) kommer fra ERP.
- **Salgstal i kundeoversigten** (tilføjet efter fase 6): knappen *Kolonner* over listen viser salg for 12, 24 og/eller 36 måneder som ekstra kolonner, der kan sorteres. Som standard vises 12 måneder. Valget huskes i browseren (cookie i et år). Nye valgfrie kolonner tilføjes i `src/domain/organizations/list-columns.ts`.
- **Købt m³, seneste 12 måneder** (tilføjet efter fase 6): feltet står under *Vores salg til kunden* på kundekortet og i formularen. Kundekortet viser også købet som andel af potentialet i m³. Feltet kan vælges som kolonne i kundeoversigten og importeres (kolonnenavn fx "Købt m3 12 mdr."). Det hentes på sigt fra ERP som salgsbeløbene.
- Landelisten har fået Belgien og Luxembourg.

**Import fra Excel/CSV** (menupunktet *Import*, kun på computer)
1. **Vælg fil:** .xlsx eller .csv. Filen læses på din egen computer og sendes først, når du trykker *Importér*.
2. **Kolonner og valg:**
   - Vælg faneblade. For hvert faneblad sættes marked, valuta og land, hvis rækken mangler dem. Fanebladets navn foreslås som marked, og "Benelux" giver EUR.
   - Kolonnerne kobles automatisk ud fra overskrifterne, og koblingen kan rettes. "Frequency" springes over som standard.
   - Vælg status, kundeklasse og ansvarlig, når feltet er tomt. Vælg også, om "Last visit / contact" tæller som fysisk besøg eller anden kontakt.
3. **Kontrollér:** hver række vises som *Ny kunde*, *Dublet*, *Mulig dublet* eller *Fejl*, med bemærkninger.
   - **Dublet:** samme CVR/reg.nr. i samme land, eller samme navn, hvor A/S, ApS, B.V. osv. ignoreres. Gælder både eksisterende kunder og rækker tidligere i filen. Springes over som standard.
   - **Mulig dublet:** navnet ligner en eksisterende kunde. Importeres som standard.
   - Du kan ændre valget for hver række og hente en rapport som CSV.
4. **Importér:** kunderne gemmes i portioner med en fremdriftsbjælke. "Seneste besøg" bliver en interaktion, og "Comments" bliver en note mærket "Importeret kommentar".

**Tolkning af værdier**
- **Lande** på dansk, engelsk, hollandsk og fransk.
- **Adresser** deles i gade, postnr. og by for DK, NL, BE, LU, SE, NO og DE. Kan en adresse ikke deles sikkert, står hele adressen i *Gade*, og rækken får en bemærkning.
- **Beløb** som "1.250.000", "1,250,000", "€ 2,5 mio", "3.2m" og "750k".
- **Datoer** fra Excel og som tekst (15-03-2026, 15.3.26, marts 2026).
- **Træsorter:** "Fyr og gran", "Redwood/Whitewood", "Vuren" osv. Andre træsorter udelades med en bemærkning.
- **Sælgere** matches på fuldt navn, fornavn eller initialer. Ukendte sælgere får standard-ansvarlig og en bemærkning.

**Tilbagerulning:** under *Tidligere importer* kan en import rulles tilbage. Kunder, der er ændret efter importen, vises først, og de fjernes kun, hvis du bekræfter. Kun den, der importerede, og administratoren kan rulle tilbage.

**Testdata**
- `npm run db:seed-dev` opretter 130 opdigtede kunder i fem markeder og to brugere (Admin og Sælger).
- `tests/fixtures/import-eksempel.xlsx` har præcis samme kolonner som jeres oversigt, med opdigtede kunder i fanebladene Danmark, Benelux og Sverige samt bevidste fejl: en række uden navn, en dublet, en ugyldig e-mail, en ukendt sælger og en ulæselig dato. Filen kan laves igen med `npx tsx scripts/generate-import-sample.mts`.

## Sådan tester du (når systemet er sat i drift)

1. Gå til **Import**, og vælg `import-eksempel.xlsx` (eller en kopi af jeres eget ark).
2. Tjek at kolonnerne er koblet rigtigt, og at "Benelux" har EUR.
3. Tryk **Kontrollér rækkerne**. Se fanerne *Fejl*, *Dubletter* og *Med bemærkninger*. Prøv at skifte en dublet til *Opret alligevel*.
4. Tryk **Importér**, og se kunderne under **Kunder**. Filtrér fx på marked "Benelux".
5. Ret en af de importerede kunder, og prøv så **Rul tilbage**. Den rettede kunde skal blive vist, før noget fjernes.
6. Åbn et kundekort, og se de nye felter: træsorter, potentiale i m³, omsætning og vores salg.

## Automatiske tests

- `npm test`: 109 tests.
  - Kolonnekobling med jeres rigtige overskrifter, lande, beløb, datoer, adresser og træsorter.
  - Dubletter, import og tilbagerulning i databasen samt adgangsregler.
- `npm run test:e2e`: hele importen af eksempelfilen og tilbagerulning i browseren, plus testene fra fase 1.

## Kendte mangler og bemærkninger

- **Gamle .xls-filer** kan ikke læses. Gem som .xlsx først.
- **Sortering på salg tager ikke højde for valuta.** 900.000 EUR sorteres under 995.000 kr. Det rettes, når salgstallene kommer fra ERP (fx ved at gemme et DKK-beløb ved siden af).
- **Eksisterende kunder opdateres ikke** ved import. Dubletter springes over eller oprettes som nye. Opdatering af salgstal fra ERP-systemet aftales senere (se `docs/plan.md`).
- **Forhåndsvisningen** viser højst 500 rækker ad gangen, men alle rækker importeres.
- **Kontaktpersoner** importeres ikke. De tastes ind fra fase 3.
- **Tilbagerullede kunder** ligger i papirkurven i 30 dage (oprydningen kommer i fase 6).
