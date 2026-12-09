# Fase 15: konkurrenter i "Ret flere" og i importen

Konkurrenterne fra fase 14 kan nu sættes på mange kunder ad gangen og læses direkte fra jeres Excel-ark.

## Ret flere på én gang
På kundelisten: **Ret flere på én gang** har et nyt felt, **Konkurrenter**. Man vælger én ændring:

| Valg | Hvad sker der |
|---|---|
| **Tilføj** *konkurrent* | Konkurrenten kommer på kunderne. De andre konkurrenter bliver stående. Svaret bliver "Kender leverandørerne". |
| **Tilføj egen produktion** | Som ovenfor, men for Egen produktion. |
| **Fjern** *konkurrent* | Konkurrenten fjernes. Var den hovedleverandør, fjernes det også. Var den den sidste, bliver svaret "Ikke udfyldt". |
| **Ved ikke / Ingen – vi er eneleverandør / Ikke udfyldt** | Erstatter det, der står i dag, og fjerner alle afkrydsede konkurrenter. |

- Det kan kombineres med de andre felter (ansvarlig, klasse, status, marked) i samme omgang.
- Inaktive konkurrenter kan kun **fjernes**. Det kan bruges til at rydde op, hvis den samme konkurrent er oprettet to gange: filtrér på den forkerte, **tilføj** den rigtige og **fjern** den forkerte. Derefter kan den forkerte slettes under Indstillinger.
- Kunder, der allerede har konkurrenten (eller svaret), røres ikke. Hver ændring kommer i ændringsloggen.

## Import fra Excel
- Kolonnen **"Own Production / Suppliers"** (og fx "Leverandører", "Konkurrenter") kobles nu til **Konkurrenter**. Teksten i cellen gemmes stadig i **Bemærkning om leverandører**, så intet går tabt.
- Navnene sammenlignes med de **aktive** konkurrenter under Indstillinger. Store/små bogstaver, accenter og ekstra mellemrum er ligegyldige. Flere navne i samme celle må adskilles med komma, semikolon, "/", "+", "og" eller linjeskift.
- Ord, der forstås:

  | I cellen | Bliver til |
  |---|---|
  | Egen produktion, Own production | Egen produktion |
  | Ved ikke, Ukendt, Unknown, ? | Ved ikke / ikke kendt |
  | Ingen, Kun os, Eneleverandør, None | Ingen – vi er eneleverandør |

  Står der både navne og fx "ved ikke", vinder navnene.
- Det, der ikke genkendes, vises som en bemærkning på rækken i forhåndsvisningen: *"Ikke genkendt som konkurrent: Mölle AB"*. Kunden importeres alligevel.
- **Tip:** ret navnene på Konkurrent 1–5 og tilføj de øvrige konkurrenter under Indstillinger **før** importen, så navnene i arket kan genkendes.
- En kolonne, der hedder "Bemærkning om leverandører", kobles til bemærkningsfeltet og lægges under teksten fra konkurrentkolonnen.
- Nye ord kan læres i `src/domain/import/competitors.ts` (listerne øverst).

## Teknik
- Migration `supabase/migrations/20261215000001_phase15_competitors_bulk_import.sql`:
  - `import_organization_rows` gemmer nu også konkurrenterne.
  - Ny funktion `bulk_set_competitors(ids, handling, konkurrent)`. Den kører med brugerens egne rettigheder, så adgangskontrol og ændringslog virker som ved én kunde ad gangen. Brugere med kun læseadgang afvises.
- Valglister i formularer kan nu have overskrifter (`groups` på `Select`).

## Sådan testes
- `tests/unit/competitors-bulk-import.test.ts`: genkendelse af navne og ord, import af en række, valgene i "Ret flere".
- `tests/db/competitors.test.ts`: tilføj, fjern og svar på mange kunder, rettigheder og import.
- `tests/e2e/competitors.spec.ts`: tilføj og fjern en konkurrent på to kunder via "Ret flere", på computer og telefon.
- Selv: Kunder → **Ret flere på én gang** → vælg **Alle … der matcher** → **Konkurrenter: Tilføj Konkurrent 3** → Opdatér. Filtrér derefter på Konkurrent 3.

## Kendte mangler
- Hovedleverandør kan ikke sættes via import eller "Ret flere". Den vælges på den enkelte kunde.
- Importen opretter ikke nye konkurrenter af sig selv. Ukendte navne skal oprettes under Indstillinger. Derefter kan konkurrenterne sættes på kunderne med "Ret flere".
