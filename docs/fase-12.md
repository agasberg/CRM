# Fase 12: dansk og engelsk

Hele CRM'et findes nu på dansk og engelsk. Hver bruger vælger selv sit sprog. Systemet kører stadig kun lokalt.

## Sådan virker det
- **Valg af sprog:** knapperne *Dansk | English* findes på login-siden og under **Min konto → Sprog**.
- **Valget gemmes på brugeren.** Det følger brugeren til telefon og computer. Første gang bruges browserens sprog: norsk og svensk giver dansk, alle andre sprog giver engelsk.
- **Adresserne er de samme** på begge sprog (fx `/kunder`). Et link, man sender til en kollega, åbner på kollegaens eget sprog.
- **Datoer og tal følger sproget:**

  | | Dansk | Engelsk |
  |---|---|---|
  | Dato | 08.12.2026 | 08/12/2026 |
  | Tal | 1.250,50 | 1,250.50 |
  | Beløb | 1.250 kr. | DKK 1,250 |

  Felter med tal læser tal skrevet på brugerens sprog. En engelsk bruger skriver altså `1,250.50`.
- **Det, der er oversat:** alle sider, knapper, fejlbeskeder og hjælpetekster, Excel-udtræk (kolonnenavne og faneblade), mødesiden/PDF, kalenderfiler (.ics), importen og navnet på appen på telefonen.
- **Mailen til *Glemt adgangskode*** er på dansk og engelsk i samme mail (dansk først). Supabase kan ikke vælge mail efter brugerens sprog.
- **Kundedata oversættes ikke:** navne, noter, referater og andet, som brugerne selv skriver, vises, som det er skrevet.

## Til den, der vedligeholder
- Alle tekster ligger i `src/i18n/da/` og `src/i18n/en/`, én fil pr. område (fx `customers.ts`, `importer.ts`).
- **Ret en tekst:** ret den i begge mapper.
- **Ny tekst:** tilføj den i den danske fil og derefter i den engelske. Mangler den engelske tekst, kan systemet ikke bygges (`npm run typecheck` siger hvor).
- En test tjekker også, at de to sprog har nøjagtig de samme tekster.
- **Valideringsbeskeder** står under `validation`.
- **Et tredje sprog** kan tilføjes senere: se kommentaren øverst i `src/i18n/locales.ts`.

## Sådan tester du
1. Log ud. Klik **English** på login-siden. Siden skifter til engelsk.
2. Log ind. Efter login vises dit gemte sprog. Gå til **Min konto → Sprog**, og vælg **English**.
3. Gå rundt i systemet:
   - kundelisten (beløb som `DKK 1,250`)
   - et kundekort (datoer som `08/12/2026`)
   - pipeline, import og rapporter
   - et Excel-udtræk
4. Opret en kunde med potentiale `1,250.50`, og tjek at det bliver gemt som 1.250,50 kr., når du skifter tilbage til dansk.
5. Skift tilbage til **Dansk**.

Automatiske tests: `npm test` og `npx playwright test`. Den nye `tests/e2e/language.spec.ts` gennemgår skift af sprog, engelske tekster og formater.

## Skal læses igennem af jer
Jeg har oversat fagordene efter bedste skøn. Tjek især disse:

| Dansk | Engelsk nu |
|---|---|
| Kundeklasse | Customer class |
| Kundeansvarlig | Account manager |
| Besøg til tiden | Visits on time |
| Ingen faste besøg | No fixed visits |
| Forfalden / Snart | Overdue / Soon |
| Koncern / moderselskab / datterselskab | Group / parent company / subsidiary |
| Salgsmulighed / Lead / Salgssag | Opportunity / Lead / Sales case |
| Påmindelse | Reminder |
| CVR / reg.nr. | Company reg. no. |
| Papirkurv | Recycle bin |
| Ændringslog | Audit log |
| Vigtig info og aftaler | Key information and agreements |

De engelske tekster ligger i `src/i18n/en/`. Send rettelser, så lægger jeg dem ind.

## Kendte begrænsninger
- **Stilguiden** (`/styleguide`, kun for udviklere) er stadig på dansk.
- **Mailen til *Glemt adgangskode*** skal sættes ind i Supabase ved idriftsættelse. Se README 4.1, punkt 8.
- **Fejl fra Business Central** i synkroniseringsloggen vises, som Business Central skriver dem.
- **Tekniske fejl** fra databasen kan stadig være på dansk eller engelsk, uanset brugerens sprog. Det gælder fx de sjældne fejl, der viser "Noget gik galt".
- **Kolonnenavne i en importfil** genkendes på både dansk og engelsk, uanset brugerens sprog.
