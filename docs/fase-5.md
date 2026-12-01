# Fase 5: status

## Hvad er lavet

**Reglerne for salgssager** (i `src/domain/sales/schema.ts` og håndhævet igen af databasen):

| Fase | Krav |
|---|---|
| Lead | Ukonkret dialog. Beløb er ikke påkrævet. |
| Salgsmulighed | Der er givet et tilbud: **beløb, dato for tilbud og forventet lukkedato** er påkrævet. |
| Afsluttet: Vundet | Afslutningsdato og **endeligt beløb**. Det endelige beløb udfyldes på forhånd med tilbudsbeløbet. |
| Afsluttet: Tabt | **Kort årsag** påkrævet, fx valgte konkurrent eller kunden sagde nej. |
| Afsluttet: Annulleret | **Kort årsag** påkrævet, fx projektet blev droppet. |

- Der er ingen sandsynlighed og ingen vægtet værdi.
- En sag kan gå direkte fra Lead til Afsluttet, og en afsluttet sag kan genåbnes. Ændringsloggen viser hvem og hvornår.
- Valuta er DKK i v1. Databasen er klar til SEK, NOK, EUR og GBP.

**Pipeline** (nyt menupunkt, også i mobilmenuen)
- **Tavle** med kolonnerne Lead, Salgsmulighed og Afsluttet. Hver kolonne viser antal og summer.
  - Træk et kort til en anden kolonne. Der spørges kun efter de felter, den nye fase kræver.
  - På mobil og med tastatur bruges **"Flyt til …"** på kortet.
- **Liste:** de samme sager i en tabel, der kan sorteres på alle kolonner.
- **Filtre:** kunde eller titel, ejer, og hvilke afsluttede der vises (30 dage / i år / alle).
- **Nøgletal:** åbne leads, værdi af åbne salgsmuligheder (med antal overskredne lukkedatoer), vundet og tabt/annulleret.
- Overskredet forventet lukkedato markeres med rødt og ikon.

**Kundekortet:** boksen *Salgssager* viser åbne sager, mens afsluttede er foldet sammen. Her findes *Ny salgssag* (med kontaktperson), *Gør til salgsmulighed* og *Afslut*.

**Forsiden "I dag":** *Åbne salgsmuligheder* viser samlet værdi og de 10 vigtigste (overskredne lukkedatoer først) med link til pipelinen. Nøgletallene for leads, salgsmuligheder og vundet, tabt og annulleret i år er nu reelle.

**Testdata:** `npm run db:seed-dev` opretter nu også ca. 40 opdigtede salgssager i alle faser.

## Sådan tester du (når systemet er i drift)

1. Åbn en kunde → **Ny salgssag** → titel → *Gem*. Sagen er et Lead.
2. **Gør til salgsmulighed**: prøv at gemme uden beløb og datoer (du får fejl), og udfyld dem så.
3. **Afslut** → vælg *Tabt* uden årsag (du får fejl), og vælg så *Vundet*. Læg mærke til, at det endelige beløb allerede er udfyldt.
4. Gå til **Pipeline** → træk et kort fra Lead til Salgsmulighed. Skift til **Liste**, og sortér på *Forv. lukket*.
5. Filtrér på ejer og kunde. Skift *Vis afsluttede* til *Alle*.
6. Se *Åbne salgsmuligheder* på **I dag**.

## Automatiske tests

- `npm test` (141 tests):
  - reglerne for hver fase og hvert udfald
  - genåbning, at kun DKK er tilladt og hvilke felter en flytning kræver
  - de samme regler i databasen.
- `npm run test:e2e` (15 tests):
  - lead → salgsmulighed → vundet på kundekortet med fejlbeskeder
  - træk-og-slip på tavlen, listevisning og forsiden.

## Kendte mangler og bemærkninger

- **Træk-og-slip** virker med mus. På telefon og tablet bruges "Flyt til …".
- **Andre valutaer** end DKK kan ikke vælges i v1. Summer lægges sammen i kroner.
- **Påmindelser** kan endnu ikke kobles til en bestemt salgssag i brugerfladen. Databasen har feltet.
- **Salgsrapporter** ud over nøgletallene er uden for v1 ("avancerede rapporter").
