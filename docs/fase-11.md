# Fase 11: Excel-udtræk af historik

Administratorer kan hente historikken på kunder som en Excel-fil. Systemet kører stadig kun lokalt.

## Hvor
- **På kundekortet:** knappen **Historik** henter én kunde.
- **Over kundelisten:** knappen **Eksportér historik** henter alle kunder, der matcher søgningen og filtrene. Det virker også med en gemt visning. Højst 5.000 kunder ad gangen.

Knapperne ses kun af administratorer. Databasen afviser også andre end administratorer.

## Valg før download
- **Periode:** seneste 12 måneder (standard), seneste 3 år, i år, alt eller selvvalgte datoer.
- **Hvad skal med:** sæt flueben ved det, der skal med (alt er valgt fra start):
  - interaktioner (besøg, opkald, mails, noter)
  - salgssager
  - påmindelser og planlagte besøg
  - ændringslog

## Indhold i filen (ét faneblad pr. emne)
| Faneblad | Indhold |
|---|---|
| Om udtrækket | Hvornår og af hvem, periode, filtre, antal kunder og rækker |
| Interaktioner | Kunde, BC-nr., dato, type, emne, referat, kontaktpersoner, logget af |
| Salgssager | Titel, fase, udfald, beløb, valuta, datoer, begrundelse, ansvarlig. Åbne sager kommer altid med, lukkede hvis de er oprettet eller lukket i perioden |
| Påmindelser og besøg | Dato, hvad, note, ansvarlig, status. Åbne kommer altid med |
| Ændringslog | Tidspunkt (dansk tid), bruger, kunde, hvad, handling, felt, gammel værdi og ny værdi. Ændringer på kundens kontaktpersoner, interaktioner, sager og dokumenter er med |

Beløb og datoer er rigtige tal og datoer, så Excel kan summere og sortere. Tekst skrives altid som tekst, aldrig som formler.

## Sikkerhed og GDPR
- Hvert udtræk registreres i ændringsloggen som *Eksporteret* med periode, antal kunder og filtre.
- Slettede poster er ikke med. Deres sletning står i ændringsloggen.
- Anonymiserede personoplysninger vises som *Persondata fjernet*.
- Hvert faneblad har højst 20.000 rækker. Bliver grænsen nået, står det på fanebladet *Om udtrækket*.

## Sådan tester du
1. Åbn en kunde, og klik **Historik**. Vælg *Alt*, og klik **Hent Excel-fil**.
2. Gå til Kunder, filtrér fx på Klasse A, og klik **Eksportér historik**. Fjern fluebenet ved alt undtagen *Ændringslog*.
3. Se udtrækket i *Ændringslog* i menuen.

Automatiske tests: `npm test` (201 tests) og `npx playwright test`.

## Kendte begrænsninger
- Mails (.msg/.eml) og dokumenter er ikke med som filer, kun som linjer i interaktionerne.
- Ændringsloggen slettes efter det antal måneder, der står under Indstillinger (standard 24). Ældre ændringer kan derfor ikke hentes.
- Kolonnenavnene følger brugerens sprog (dansk eller engelsk) fra fase 12.
