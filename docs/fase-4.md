# Fase 4: status

## Hvad er lavet

**Forsiden "I dag"** er startsiden efter login og første punkt i menuen.
- **Mine kunder / Alle:** viser enten de kunder, påmindelser og besøg, du selv er ansvarlig for, eller alt. Det er klar til flere brugere.
- **Nøgletal:**
  - forfaldne besøg
  - aktive kunder, der aldrig er besøgt
  - påmindelser i dag og forfaldne påmindelser
  - åbne salgsmuligheder og leads
  - vundet, tabt og annulleret i år.

  Salgstallene bliver først reelle, når pipelinen kommer i fase 5.
- **Kalender:** månedsvisning med pile og *I dag*. Prikker viser planlagte besøg, påmindelser (rød hvis forfalden) og logget kontakt. Klik på en dag viser dagens planlagte besøg og påmindelser. Loggede kontakter er foldet sammen, hvis der er mange.
- **Påmindelser:** forfaldne og de næste 7 dage, på tværs af kunder. Fluebenet giver *Udført og log som …* eller *Kun udført*.
- **Planlagte besøg, næste 30 dage.**
- **Forslag til kontakt:** aktive kunder, der aldrig er besøgt eller er forfaldne.
  - Aldrig besøgt står først (største potentiale først). Derefter kommer de mest overskredne *i forhold til klassens interval*.
  - Alt gælder pr. kunde: et besøg hos én kontaktperson tæller for hele kunden.
  - Seneste kontakt af enhver art vises. *Planlæg besøg* opretter besøget direkte fra listen.
- **Genovervej besøg:** kunder med "Ingen faste besøg", hvor genovervejelsesdatoen er nået.
- **Åbne salgsmuligheder:** pladsholder til fase 5.

**Besøg på kundekortet**
- **Næste besøg** viser, hvorfra datoen kommer: *Planlagt*, eller *Beregnet: seneste besøg + 6 mdr. (klasse B)*.
- **Planlæg besøg** med dato og note. Planlagte besøg kan *flyttes* eller *aflyses*. Aflyses et besøg, falder næste besøg tilbage til den beregnede dato.
- **Log → Fysisk besøg** foreslår at markere det planlagte besøg som gennemført. Feltet er sat til som standard og kan fravælges. Næste besøg beregnes så ud fra det loggede besøg.
- **Seneste kontakt (alle typer)** og *Seneste fysiske besøg* vises hver for sig.

**"Ingen faste besøg"** (Rediger → Besøgsfrekvens)
- Kræver en årsag: Lavt potentiale · Handler kun online/telefonisk · Geografi · Kundens ønske · Andet. Uddybning og "Genovervej den"-dato er valgfri.
- Kunden tæller ikke som forfalden eller aldrig besøgt og kommer ikke med i forslagene. Den kan stadig planlægges og besøges.
- Kundeoversigten har et filter for "Ingen faste besøg". Ændringsloggen viser, hvem der har slået det til.

**Indstillinger** (kun admin, i menuen): besøgsinterval for A, B og C, hvornår et besøg er "Snart", maks. filstørrelse samt opbevaringstid for ændringslog og papirkurv. Ændringer slår igennem med det samme.

## Sådan tester du (når systemet er i drift)

1. Log ind. Du lander på **I dag**. Klik rundt i kalenderen, og skift mellem *Mine kunder* og *Alle*.
2. Under *Forslag til kontakt*: tryk **Planlæg besøg** ved en kunde, vælg dato og gem. Kunden står nu under *Planlagte besøg* og i kalenderen.
3. Åbn kunden. Tryk **Log** → *Fysisk besøg*, og læg mærke til feltet "Markér det planlagte besøg … som gennemført". Gem, og se at *Næste besøg* nu er beregnet ud fra klassen.
4. Prøv **Flyt** og **Aflys** på et planlagt besøg.
5. **Rediger** en kunde → *Besøgsfrekvens* → *Ingen faste besøg*. Prøv at gemme uden årsag, vælg så en årsag og en genovervejelsesdato.
6. **Indstillinger**: ændr intervallet for klasse A, og se at næste besøg flytter sig på A-kunderne. Sæt det tilbage bagefter.

## Automatiske tests

- `npm test` (134 tests). Besøgsreglerne er testet med:
  - månedsskift og skudår
  - ingen besøg, klasseskift og aflyst planlagt besøg
  - "Ingen faste besøg" og at et logget besøg gennemfører det planlagte
  - seneste kontakt uden noter
  - rækkefølgen i *Forslag til kontakt*.
- `npm run test:e2e` (13 tests):
  - forsiden og planlægning fra forslagslisten
  - planlæg → log besøg → planlagt besøg gennemført
  - "Ingen faste besøg" kræver årsag
  - indstillinger.

## Rettet undervejs

- Bekræftelsen efter *Log* øverst på kundekortet blev kun vist på mobil. Den vises nu også på computer.
- Efter en fejlbesked i kundeformularen sprang "Ingen faste besøg" tilbage til "Følg kundeklassen", uden at det kunne ses. Det er rettet.

## Tilføjet efter fase 6: Ny opgave fra kalenderen

- Knappen **Ny opgave** under kalenderen på forsiden opretter en påmindelse på den valgte dag. Typen kan være *Påmindelse*, *Ring*, *Send e-mail*, *Send tilbud* eller *Andet*.
- Kunden er valgfri. **Uden kunde** er det en privat påmindelse: kun den, der har oprettet den, kan se den (det sikres i databasen). Den kan kun markeres som udført, da der ikke er en tidslinje at logge på.
- **Med kunde** vises påmindelsen også på kundekortet, præcis som påmindelser oprettet dér.
- Den nye type *Påmindelse* kan også vælges på kundekortet. Logges den som udført, bliver den til *Andet* på tidslinjen.

## Kendte mangler og bemærkninger

- **Påmindelser oprettes** på kundekortet. Forsiden har ingen "Ny påmindelse"-knap, fordi man først skal vælge kunde.
- **Kalenderen** viser kun data fra CRM'et. Synkronisering med Outlook-kalenderen er uden for v1.
- **Salgsmuligheder** på forsiden og selve pipelinen kommer i fase 5.
- **Menuen** viser *Indstillinger* og *Stilguide* for alle i v1. Siderne kan kun åbnes af admin. Når der kommer flere brugere, skjules punkterne også i menuen.

## Tilføjet efter fase 17: Log interaktion fra forsiden
- Knappen **Log interaktion** står øverst på forsiden, ved siden af **Ny opgave** (se "Ny forside" nedenfor). Den vises kun for brugere, der må rette.
- Datoen er den dag, der er valgt i kalenderen. Er dagen i fremtiden, bruges i dag, for man kan ikke logge noget, der ikke er sket.
- Først vælger man kunden. Skriv i "Søg kunde" for at indsnævre listen. Dine egne kunder står øverst. Den første kunde i søgeresultatet er valgt på forhånd, så Enter eller **Videre** går direkte videre.
- Derefter åbner den samme Log-dialog som på kundekortet: type, dato, emne, referat, deltagere og filer. Et fysisk besøg kan også markere kundens planlagte besøg som gennemført.
- Efter **Gem** vises en besked med et link til kundekortet. Forsidens tal og kalender opdateres.
- Teknik:
  - `src/components/dashboard/LogInteractionButton.tsx`
  - server-handlingen `getLogContext` i `src/app/[lang]/(app)/i-dag/actions.ts`, der henter kundens kontaktpersoner og planlagte besøg
  - Selve gemningen bruger `saveInteraction` fra kundekortet, så reglerne er de samme.
- Test: `tests/e2e/visits.spec.ts`, "log an interaction from the front page" (computer og telefon).

## Ny forside (december 2026)
Forsiden er bygget om, så den er mere overskuelig. Den afløser beskrivelsen af forsiden øverst i dette dokument.

Rækkefølge på computer:
1. **Knapper:** *Log interaktion*, *Ny opgave* og *Hent i min kalender*. Knapperne bruger den dag, der er valgt i kalenderen.
2. **Fire nøgletal:**
   - *Besøg der mangler* (forfaldne + aldrig besøgt)
   - *Påmindelser i dag*
   - *Åbne salgsmuligheder*
   - *Vundet i år*
3. **Min dag** (venstre) og en **kompakt kalender** (højre):
   - *Min dag* viser den valgte dag: planlagte besøg, påmindelser (udførte er streget over) og loggede kontakter.
   - På dagen i dag vises også de forfaldne påmindelser øverst (rød overskrift) og *Tag stilling til besøg* (kunder med "Ingen faste besøg", hvor datoen er nået).
   - Står man på en anden dag, er der et link *Tilbage til i dag*.
   - Kalenderen viser kun måneden med prikker. Klik på en dag for at se den under *Min dag*.
4. **Tre bokse:** *Forslag til kontakt*, *Planlagte besøg* (næste 30 dage) og *Åbne salgsmuligheder* (nærmeste lukkedato øverst).

Fælles for listerne:
- Alle lister viser højst 5 linjer og har *Vis alle (N)*.
- Den separate boks *Påmindelser* er væk. Påmindelserne står nu under *Min dag* og i kalenderen.

På telefon er rækkefølgen: knapper, *Min dag*, nøgletal, kalender, bokse. Trykker man på en dag i kalenderen, ruller siden op til *Min dag*.

Teknik:
- `src/app/[lang]/(app)/i-dag/page.tsx`: siden. Funktionerne `MyDay` og `Calendar` ligger nederst i filen.
- `src/components/dashboard/ShowMore.tsx`: "Vis alle"-listen.
- `src/components/dashboard/CalendarDayLink.tsx`: rul til *Min dag* på små skærme.
- `DashboardTasks` har fået `limit` og viser udførte påmindelser.
- `Suggestions` er gjort kompakt.

Test: `tests/e2e/visits.spec.ts`. Ny test: "choosing a day in the calendar shows it under Min dag" (computer og telefon).
