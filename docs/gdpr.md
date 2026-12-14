# GDPR-dokumentation for CRM'et

Kort dokumentationspakke til virksomhedens fortegnelse over behandlingsaktiviteter (artikel 30). Den skal gennemgås af den, der er ansvarlig for GDPR i virksomheden.

## 1. Hvilke personoplysninger behandles

| Kategori | Oplysninger | Hvem |
|---|---|---|
| Kontaktpersoner hos kunder og potentielle kunder | Navn, titel, afdeling, arbejds-e-mail, telefon, mobil, rolle i købsbeslutning, noter, om personen er stoppet | Ansatte hos kunder |
| Interaktioner | Referater og noter fra møder, opkald og besøg, med dato og deltagende kontaktpersoner | Kontaktpersoner og egne medarbejdere |
| E-mails | Afsender, modtagere, cc, dato, emne, brødtekst og originalfilen (.msg/.eml) | Afsendere og modtagere |
| Dokumenter | Aftaler, tilbud, billeder og andre filer, der kan indeholde navne | Efter indhold |
| Firmaoplysninger | Generel e-mail og telefon kan være en enkeltmandsvirksomheds personlige | Kunder |
| Brugere af systemet | Navn, e-mail, rolle, adgangskode (krypteret), evt. 2FA, hvem der har ændret hvad og hvornår | Egne medarbejdere |

Der behandles **ingen følsomme oplysninger** (artikel 9) eller CPR-numre. Fritekstfelter må ikke bruges til den slags. Det skal medarbejderne vide.

## 2. Formål og grundlag

- **Formål:** at pleje kunderelationer og sælge virksomhedens produkter. Det omfatter at huske aftaler, planlægge besøg og følge salgssager.
- **Retsgrundlag:** legitim interesse (artikel 6, stk. 1, litra f) i at administrere B2B-kunderelationer. For egne brugere: ansættelsesforholdet.
- Der sendes **ingen markedsføring** fra systemet, og der laves ingen profilering eller automatiske afgørelser.

## 3. Hvor ligger oplysningerne (databehandlere)

| Databehandler | Rolle | Placering af data | Overførselsgrundlag | Databehandleraftale |
|---|---|---|---|---|
| **Supabase Inc.** (USA) | Database, login, filer, Supabase' egen daglige backup | **Frankfurt, EU** (eu-central-1) | EU's standardkontraktbestemmelser (SCC) og EU-US Data Privacy Framework, hvis certificeret | Supabase *Data Processing Addendum*: accepteres i dashboardet (Organization → Legal) |
| **Vercel Inc.** (USA) | Afvikling af hjemmesiden | Serverfunktioner i **Frankfurt** (fra1). Tekniske logs (IP, tidspunkt, adresse) kan behandles uden for EU | SCC / Data Privacy Framework | Vercel *DPA*: accepteres i dashboardet (Settings → Legal) |
| **OpenStreetMap Foundation** (UK) | Adressesøgning til kortet (kun gade, postnr., by, land) og kortbilleder (brugerens IP-adresse) | UK/EU | UK har EU-tilstrækkelighedsafgørelse | Ingen DPA; bruges efter OSMF's brugsvilkår. Kan skiftes til en EU-udbyder med DPA (se `docs/fase-13.md`) |
| **Backup-udbyder** (fx Hetzner Online GmbH, Tyskland) | Krypteret natlig backup | **EU** | Ingen overførsel, hvis udbyderen er europæisk | Udbyderens AVV/DPA |
| **GitHub / Microsoft** (USA) | Kører den natlige backup | Backuppen dannes kortvarigt på en server hos GitHub (typisk i USA). Den krypteres, før den sendes videre og slettes, når kørslen slutter | SCC / Data Privacy Framework | GitHub *Data Protection Agreement* |
| **Resend Inc.** (USA) | Mails om nulstilling af adgangskode (modtagerens e-mail og navn) | Afsendes fra **Irland, EU** (eu-west-1). Logs og support kan behandles i USA | EU's standardkontraktbestemmelser (SCC) i Resends DPA | Resend *DPA*: accepteres i deres dashboard |

**Google Maps er ikke en databehandler.** "Rutevejledning" og "Besøgstur" (fase 13 og 16) åbner Google Maps med kundernes adresser i linket. Det sker kun, når brugeren selv trykker. Google modtager kun adresserne, ikke navne eller andre oplysninger. Det svarer til, at brugeren selv skriver adressen i Google Maps.

**Vurdér GitHub-punktet.** Ønsker I, at kundedata aldrig behandles uden for EU, kan backup-kørslen flyttes til en server i EU (en *self-hosted runner*). Det er en mindre opgave for en udvikler.

## 4. Hvem har adgang

- **Roller:** Admin (alt), Sælger (læse og skrive), Læseadgang (kun læse). Adgangen håndhæves i selve databasen, ikke kun i brugerfladen.
- Nye brugere inviteres af en administrator. Ingen kan oprette sig selv: et login kræver et hemmeligt invitationslink, der virker i 14 dage og kun for den inviterede e-mail. Det tjekkes i databasen.
- **Login:** e-mail og adgangskode (mindst 10 tegn med store og små bogstaver og tal). Totrinsbekræftelse med en godkendelses-app er obligatorisk for alle. Browseren husker login i 30 dage. Gentagne forkerte forsøg begrænses.
- Leverandørernes medarbejdere har kun adgang efter deres databehandleraftaler, fx ved support.

## 5. Opbevaring og sletning

| Hvad | Hvor længe | Hvordan |
|---|---|---|
| Kunder, kontakter og interaktioner | Så længe der er en kunderelation, eller indtil de slettes | Slettes manuelt. Se 6 |
| Slettede poster (papirkurv) | 30 dage (kan ændres i *Indstillinger*) | Slettes automatisk og endeligt hver nat, inklusive filer |
| Ændringslog | 24 måneder (kan ændres i *Indstillinger*) | Slettes automatisk hver nat |
| Natlige backups | 35 dage | Slettes automatisk. Slettede oplysninger kan altså findes i backups i op til 35 dage |
| Supabase' egne backups | 7 dage | Hos Supabase |

**Anbefaling:** Gennemgå én gang om året potentielle og inaktive kunder samt kontaktpersoner, der er stoppet. Slet eller anonymisér dem, I ikke længere har brug for.

## 6. Registreredes rettigheder: sådan gør du i systemet

| Ret | Sådan |
|---|---|
| **Indsigt / dataportabilitet** (art. 15 og 20) | Kontaktperson: knappen **GDPR** ved personen → *Hent eksport*. Kunde: **Eksportér** øverst på kundekortet. Det giver en JSON-fil med alle oplysninger. Dokumentfiler hentes separat fra kundekortet. Eksporten registreres i ændringsloggen |
| **Berigtigelse** (art. 16) | Ret oplysningerne direkte. Ændringen logges |
| **Sletning** (art. 17) | **GDPR** → *Anonymisér*, som fjerner navn, e-mail, telefoner, titel og noter, også i ændringsloggen, men bevarer tidslinjen. Eller (admin) *Slet permanent*. **Fritekst i referater og e-mails kan nævne personen.** Dialogen viser de interaktioner, personen er koblet til, så de kan gennemgås og rettes eller slettes. Oplysningerne findes stadig i backups i op til 35 dage |
| **Indsigelse** (art. 21) | Vurderes konkret. Ved medhold slettes eller anonymiseres personen som ovenfor |

Svar på henvendelser inden for **en måned**.

## 7. Sikkerhed (artikel 32)

- Al trafik er krypteret (HTTPS). Database og backups ligger krypteret hos udbyderne. Den natlige backup krypteres desuden med jeres egen nøgle (AES-256).
- Adgangskontrol i databasen pr. rolle, obligatorisk 2FA og en automatisk ændringslog over oprettelse, ændring, sletning, eksport og anonymisering.
- Filer kontrolleres ved upload. E-mails vises kun som tekst. Downloadlinks udløber efter 60 sekunder.
- Daglig backup hos to uafhængige udbydere og en afprøvet gendannelsesprocedure (`docs/drift.md`).
- Se også `docs/sikkerhed.md`.

## 8. Brud på persondatasikkerheden

Ved mistanke om, at uvedkommende har haft adgang til data:
1. Kontakt udvikleren straks. Skift adgangskoder og nøgler.
2. Vurdér risikoen. Anmeld til **Datatilsynet inden 72 timer** (datatilsynet.dk), medmindre bruddet sandsynligvis ikke indebærer en risiko.
3. Dokumentér bruddet, også selv om det ikke anmeldes.
