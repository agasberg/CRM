# Fase 7: status

Rettelser efter gennemgangen af første udgave og tre nye funktioner. Systemet kører stadig kun lokalt.

## Rettelser

**1. Et planlagt besøg skjuler ikke længere, at en kunde er forfalden**
- Før: et planlagt besøg erstattede altid den beregnede dato. Planlagde man et besøg langt ude i fremtiden, så kunden ud til at være i orden.
- Nu beregner databasen også, hvornår klassen kræver besøg (`due_by_class_on`), uden at se på det planlagte besøg.
- Ligger det planlagte besøg **efter** den dato, får kunden mærket **"Planlagt for sent"** i kundelisten og på kundekortet. Kortet viser også teksten "Klasse A kræver besøg senest …".
- Når klassens dato er passeret, tæller kunden som **Forfalden**. Det gælder i filtre, på forsiden og i "Forslag til kontakt", selv om der er et planlagt besøg. Dage over tid regnes fra klassens dato.
- Et planlagt besøg, der ligger før klassens dato, fungerer som før.

**2. Salgssager har valuta**
- Feltet *Valuta* (DKK, EUR, SEK, NOK, GBP) findes på ny og redigér salgssag.
- Feltet er forudfyldt med kundens potentiale-valuta og skifter med, når man vælger kunde i pipelinen.
- Beløb vises i sagens valuta overalt: kort, liste, kundekort, forside og mødeforberedelse.
- Summer (pipeline-kolonner, nøgletal, forsiden) lægges sammen **pr. valuta** og omregnes aldrig, fx "300.000 kr. + 12.000 EUR".

**3. Søgning finder også referater og noter**
- Søgefeltet i kundelisten søger nu også i tidslinjen: emne og referat/notat på besøg, møder, telefonsamtaler, e-mails og noter.
- Slettede poster i tidslinjen tæller ikke med.
- Rækker, der kun matcher i tidslinjen, får teksten *"Fundet i tidslinjen"*, så man kan se hvorfor kunden er med.

**4. Skrifttype**
- Det rigtige system har hele tiden haft skriften (Work Sans) liggende selv. Den hentes ikke fra Google, og sikkerhedsreglerne (CSP) tillader kun skrifter fra egen server.
- Det var kun den klikbare demo, der hentede skriften fra Google. Det er rettet dér også.

**5. Kundekortet er delt op i faner**
- Øverst står altid: navn, klasse, status, by, kundeansvarlig, telefon, knapperne og *Vigtig info og aftaler*.
- Fanerne:
  - **Overblik:** tidslinje, besøg og påmindelser
  - **Kontakter** (antal)
  - **Salg** (antal åbne sager): vores salg til kunden og salgssager
  - **Stamdata:** alle øvrige felter
  - **Dokumenter** (antal)
- Fanen står i adressen (fx `…/kunder/<id>#salg`), så et link eller en genindlæsning åbner samme fane.
- Fanerne kan betjenes med piletasterne. Et halvt udfyldt felt bevares, når man skifter fane.

## Nye funktioner

**Excel-eksport af kundelisten**
- Knappen *Eksportér til Excel* over kundelisten.
- Eksporten følger den aktuelle søgning, de aktuelle filtre og sorteringen og indeholder **alle** matchende kunder, ikke kun den viste side.
- Kolonnerne har danske overskrifter: stamdata, kundeansvarlig, besøgsdatoer og -status, "Planlagt for sent", åbne salgsmuligheder, potentiale, salg 12/24/36 mdr., købt m³ og valuta.
- Tal og datoer er rigtige tal og datoer, så Excel kan summere og sortere. Øverste række er frosset, og der er filterknapper.
- Arket *Om eksporten* viser tidspunkt, antal og hvilke filtre der var valgt.
- Tekst skrives altid som tekst, aldrig som formel (beskyttelse mod "formel-injektion").

**Mødeforberedelse (print / PDF)**
- Knappen *Mødeforberedelse* på kundekortet åbner én side med:
  - nøgletal, salg, potentiale og besøgsstatus
  - *Vigtigt at vide*
  - kontaktpersoner med roller og telefonnumre
  - de 8 seneste kontakter med referat
  - åbne salgssager
  - planlagte besøg og påmindelser
  - linjer til noter fra mødet
- *Udskriv / gem som PDF* åbner browserens printdialog. Vælg "Gem som PDF" dér for at få en PDF.
- Menuer og knapper kommer ikke med på udskriften.

**Kalenderfiler (.ics) til Outlook, Google og iPhone**
- **Planlagt besøg:** *Kalender* ved hvert planlagt besøg på kundekortet (heldagsaftale med adresse og link til kundekortet).
- **Påmindelse:** kalenderikonet ved hver åben påmindelse. Med klokkeslæt bliver det en aftale på 30 minutter, ellers en heldagsaftale.
- **Forsiden:** *Hent i min kalender* henter alle dine planlagte besøg og åbne påmindelser for de næste 90 dage (plus forfaldne fra de sidste 30 dage).
- Henter man den samme aftale igen, opdateres den i kalenderen i stedet for at blive dobbelt.

## Sådan tester du

1. Start lokalt som før (`npm run dev`) og log ind som `admin@example.com`.
2. **Planlagt for sent:**
   - Find en forfalden A-kunde, og planlæg et besøg om 2 måneder.
   - Kunden er stadig *Forfalden* og har mærket *Planlagt for sent*.
   - Planlægger du i stedet om 5 dage, er kunden i orden.
3. **Valuta:** Opret en salgssag på en svensk kunde. Valuta er forudfyldt med SEK. Se summerne i Pipeline.
4. **Søgning:** Log en note med et usædvanligt ord, og søg på ordet i Kunder. Kunden vises med "Fundet i tidslinjen".
5. **Excel:** Filtrér fx på Klasse A, og klik *Eksportér til Excel*.
6. **Mødeforberedelse:** Åbn et kundekort, klik *Mødeforberedelse* og derefter *Udskriv / gem som PDF*.
7. **Kalender:** Klik *Kalender* ved et planlagt besøg, og åbn filen. Prøv også *Hent i min kalender* på forsiden.

Automatiske tests: `npm test` (unit og database, 170 tests) og `npx playwright test` (18 browsertests på computer og mobil).

## Kendte begrænsninger

- **Intet kalender-abonnement endnu:** filerne hentes manuelt, så senere ændringer kommer ikke selv med i kalenderen. Et abonnement kræver et personligt, hemmeligt link pr. bruger. Det kan bygges, når systemet er sat i drift.
- **Ingen valutaomregning:** summer i forskellige valutaer vises side om side.
- **Søgning i tidslinjen** dækker emne og referat. Den dækker ikke indholdet af vedhæftede filer.
- **Excel-eksporten** er begrænset til 20.000 kunder pr. fil.
