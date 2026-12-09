# Fase 17: statistik over konkurrenter

Under **Rapporter** er der nu to faner: **Besøg til tiden** (som før) og **Konkurrenter**. Fanen **Konkurrenter** viser to ting:
- hvem der ellers leverer til kunderne
- hvor godt feltet "Konkurrenter og leverandører" på kundekortet er udfyldt

## Sådan bruges det
1. Gå til **Rapporter → Konkurrenter**.
2. Vælg øverst, hvad der tælles med: **Aktive kunder** (standard), **Emner** eller **Aktive kunder og emner**.
3. **Udfyldt:**
   - viser hvor stor en del af kunderne, der har et svar, i alt og pr. klasse
   - et svar tæller også, hvis det er "Ved ikke", for så har nogen spurgt
   - grøn er mindst 80 %, orange er 50–79 %, og rød er under 50 %
   - "N ikke udfyldt" åbner kundelisten med netop de kunder, så sælgerne kan gå dem igennem
   - under **Svar** står fordelingen: kender leverandørerne, ved ikke, eneleverandør og egen produktion
4. **Pr. konkurrent:** for hver konkurrent står:
   - **Kunder:** antal kunder, konkurrenten leverer til
   - **Hovedleverandør:** antal kunder, hvor konkurrenten er hovedleverandør
   - **Andel:** andel af de kunder, hvor leverandørerne er kendt
   - fordelingen på **klasse A, B og C**
   - de tre **største markeder**

   Klik på et tal for at se kunderne i kundelisten.
5. **Udfyldt pr. kundeansvarlig** viser, hvem der mangler at udfylde.
6. **Pr. marked** viser, hvor godt feltet er udfyldt, og den største konkurrent på hvert marked.

## Godt at vide
- Tallene er kun så gode som det, der står på kundekortene. Brug "ikke udfyldt"-linkene, og lad sælgerne fylde ud, fx med "Ret flere på én gang" (fase 15).
- En kunde kan have flere konkurrenter. Derfor kan andelene give mere end 100 % tilsammen.
- En deaktiveret konkurrent vises kun, så længe kunder stadig har den. En konkurrent, der er slettet fra listen, tælles ikke. En note fortæller, hvor mange kunder der stadig nævner en slettet konkurrent.
- Slettede kunder i papirkurven og inaktive kunder tælles ikke med.
- Rapporten læser de samme data som kundelisten, med de samme rettigheder. Der er ikke ændret noget i databasen.

## Teknik
- `src/domain/reports/competitor-report.ts` beregner tallene. Det er ren TypeScript uden database, så det er nemt at teste.
- `src/app/[lang]/(app)/rapporter/konkurrenter/page.tsx` er siden. Den henter kunderne fra `organization_overview` i bidder af 1000.
- `src/components/reports/ReportNav.tsx` er fanerne under Rapporter.
- Teksterne ligger i `src/i18n/da/reports.ts` og `src/i18n/en/reports.ts` under `tabs` og `comp`.

## Sådan testes
- `tests/unit/competitor-report.test.ts` tester:
  - udfyldningsgrad i alt og pr. klasse, ansvarlig og marked
  - tal pr. konkurrent
  - inaktive og slettede konkurrenter
- `tests/e2e/competitors.spec.ts`, "fase 17": fanen, valget mellem aktive kunder og emner, tabellerne, og at "ikke udfyldt" åbner den filtrerede kundeliste. Testen kører på computer og telefon.

## Kendte mangler
- Ingen udvikling over tid. Rapporten viser, hvordan det ser ud i dag.
- Ingen Excel-udtræk af rapporten. Kundelisten kan dog eksporteres med konkurrentfilteret.
- Markedet på "Pr. marked" er det, der står på kunden. Kunder uden marked samles under "Intet marked" og kan ikke åbnes som liste derfra.
