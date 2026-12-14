# Fase 3: status

## Hvad er lavet

Alt nedenfor ligger på kundekortet.

**Kontaktpersoner**
- Opret, ret og slet. Felter: navn, titel, afdeling, e-mail, telefon, mobil, rolle i købsbeslutning, *Primær kontakt* (højst én pr. kunde) og *Stoppet hos kunden*.
- Kontakter, der er stoppet, skjules under "Vis … der er stoppet", så historikken bevares.

**Tidslinje og hurtig logning**
- **Log** (øverst på kortet, på tidslinjen og som svævende knap på mobil): vælg type, skriv referat, tryk *Gem*. Det er tre klik.
  - Typer: Fysisk besøg · Virtuelt møde · Telefon · E-mail · Andet · Note.
  - Dato er i dag som standard. Kontaktpersoner og vedhæftede filer er valgfrie.
- Kun *Fysisk besøg* nulstiller besøgsuret. Næste besøg beregnes straks igen.
- Tidslinjen kan filtreres på type, og poster kan rettes og slettes. Lange referater foldes sammen. De seneste 50 vises, og "Vis ældre" henter flere.

**E-mail fra Outlook**
- Træk en e-mail fra klassisk Outlook direkte ind på tidslinjen, eller brug *Tilføj e-mail*. .eml-filer virker også.
- Systemet læser afsender, modtagere, cc, dato, emne og brødtekst og laver en interaktion af typen *E-mail* med originalfilen vedhæftet.
- Kontaktpersoner, hvis e-mailadresse står i mailen, kobles på automatisk.
- Kan filen ikke læses som e-mail, gemmes den som almindeligt dokument med en tydelig besked.
- Mailens indhold vises kun som tekst, aldrig som HTML. Det beskytter mod skadeligt indhold.

**Dokumenter**
- Upload med knap eller træk-og-slip. Kategori: Aftale, Tilbud, E-mail eller Andet.
- Tilladt: PDF, Word/Excel/PowerPoint, billeder, .msg, .eml, .txt og .csv. Højst 25 MB (Indstillinger).
- Filerne ligger i privat lager og hentes med et link, der kun virker i 60 sekunder.
- Efter upload tjekker serveren filens *indhold*. En fil, der udgiver sig for at være en anden type (fx et program omdøbt til .pdf), afvises og slettes.

**Påmindelser**
- Typer: Ring · Send e-mail · Send tilbud · Andet. Med dato, valgfrit klokkeslæt og valgfri kontaktperson.
- Forfaldne påmindelser markeres med rødt og et ikon.
- Fluebenet giver to valg: *Udført og log som Telefon/E-mail/Andet* eller *Kun udført*.
- Udførte påmindelser fra de seneste 30 dage kan vises og genåbnes.

**Seneste kontakt (alle typer)** vises nu under Besøg på kundekortet.

## Sådan tester du (når systemet er i drift)

1. Åbn en kunde, og opret en kontaktperson med e-mail.
2. Tryk **Log** → *Telefon* → skriv et referat → **Gem**. Tjek at den står øverst på tidslinjen.
3. Træk en e-mail fra Outlook ind på tidslinjen. Tjek afsender, dato og tekst, og at kontaktpersonen er koblet på, hvis adressen passer.
4. Upload en PDF under Dokumenter, og hent den igen.
5. Opret en påmindelse, og tryk på fluebenet → *Udført og log som Telefon*.
6. Log et *Fysisk besøg*, og se at *Næste besøg* bliver beregnet ud fra kundeklassen.
7. På mobilen: brug den runde **Log**-knap nederst.

## Automatiske tests

- `npm test` (126 tests).
  - Filtyper og afvisning af forklædte filer.
  - Læsning af .msg og .eml (testfiler i `tests/fixtures/`, lavet med `npx tsx scripts/generate-email-samples.mts`).
  - Omsætning af HTML til tekst og validering.
  - I databasen: logning med kontakter, kontakter fra anden kunde afvises, e-mail kobles til kontakter, e-mail nulstiller ikke besøgsuret, og adgangsregler for påmindelser.
- `npm run test:e2e`: hele forløbet på kundekortet i browseren og Log-knappen på mobil.

## Kendte mangler og bemærkninger

- **Test af Outlook-filer:** .msg-læsningen er testet med en fil lavet efter Outlooks filformat, ikke med en rigtig mail fra jeres Outlook. Prøv med et par rigtige mails, når systemet er i drift.
- **Træk-og-slip fra Outlook** virker med klassisk Outlook til Windows. Fra nye Outlook / Outlook på nettet gemmes mailen først som fil.
- **Vedhæftninger i en e-mail** pakkes ikke ud. De findes i den gemte originalfil, og beskeden ved upload fortæller, hvor mange der er.
- **Planlagte besøg**, og at et logget besøg markerer det planlagte som gennemført, kommer i fase 4 sammen med forsiden "I dag", der samler påmindelser på tværs af kunder.
- **Sletning og anonymisering af kontaktpersoner af GDPR-hensyn** kommer i fase 6. Sletning her flytter til papirkurven.
- **Halvfærdige uploads**, fx hvis browseren lukkes undervejs, ryddes op af natlige job i fase 6.

## Tilføjet efter fase 17: Filter på branche
- Kundeoversigten har et filter **Branche** ved siden af *Marked*. Man vælger én branche ad gangen: Vindue, Møbel, DIY, Trappe, Kister, Vinkasser, Osteplader eller Andre. Man kan også vælge *Branche ikke udfyldt* for at finde kunder, hvor feltet mangler.
- Filteret står i adressen (`?branche=stairs`, eller `?branche=ikke-udfyldt` for kunder uden branche). Derfor virker det også på **Kort**, i **Excel-udtrækket** og i **gemte visninger**. Excel-udtrækket skriver fx "Branche: Trappe" under filtre.
- Branchen vises også som kolonne i kundeoversigten, lige efter *Marked*. Man kan sortere på kolonnen: kunderne står så samlet branche for branche, i samme rækkefølge som i listen (Vindue, Møbel, DIY, Trappe, Kister, Vinkasser, Osteplader, Andre), og kunder uden branche står sidst. På telefon står branchen under kundens navn, efter byen.
- Listen over brancher er fast. Kister, Vinkasser og Osteplader blev tilføjet 14.12.2026 (migrationen `20261216000001_more_industries.sql`). Importen genkender dem også, fx "Kister", "Coffins", "Vinkasser", "Weinkisten", "Osteplader" og "Cheese boards".
- Sådan tilføjes en ny branche:
  1. Lav en ny migration med `alter type public.industry add value '<kode>' before 'other';`, så "Andre" bliver ved med at stå sidst.
  2. Kør `npm run db:types`. Filteret og kundeformularen henter listen derfra.
  3. Skriv navnet i `labels.industry` i `src/i18n/da/labels.ts` og `src/i18n/en/labels.ts`. Typecheck melder fejl, hvis et navn mangler.
  4. Tilføj eventuelt ord, som importen skal genkende, i `industryWords` i `src/domain/import/values.ts`.
- Teknik:
  - `industryFilters` og `branche` i `src/domain/organizations/list-params.ts`
  - selve filteret i `applyListFilters` i `src/lib/data/organizations.ts`
  - rullelisten i `src/components/organizations/ListFilters.tsx`
- Test: `tests/unit/industry-filter.test.ts`, og "customers can be filtered by industry" i `tests/e2e/customers.spec.ts` (computer og telefon).
