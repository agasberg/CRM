# Fase 10: status

Systemet kan nu bruges af flere personer. Det kører stadig kun lokalt.

Se `docs/brugere.md` for den fulde guide til administratorer.

## Nyt
- **Menupunktet Brugere** (kun for admin):
  - liste over brugere med rolle, adgang, seneste login, 2-trinsbekræftelse og antal kunder
  - liste over åbne invitationer
- **Invitationer:** admin skriver navn, e-mail og rolle og får et hemmeligt link, der virker i 14 dage. Kollegaen opretter selv sin adgangskode på siden *Opret din adgang*.
- **Ret bruger:** navn, rolle og adgang (Aktiv / Deaktiveret). Der skal altid være mindst én aktiv admin.
- **Overdrag:** flytter en brugers kunder, åbne påmindelser, åbne salgsmuligheder og planlagte besøg til en kollega med ét klik. Alt kommer i ændringsloggen.
- **Glemt adgangskode?** på login-siden. Brugeren får en mail med et link og vælger en ny adgangskode.
- **Mine kunder:** nyt hurtigfilter over kundelisten, der viser de kunder, man selv er ansvarlig for.
- **Hurtigere kundeliste:** databasens adgangskontrol tjekkes nu én gang pr. forespørgsel i stedet for én gang pr. kunde. Kundelisten og søgningen åbner nu på en brøkdel af tiden (fx 2,3 sek. → 0,04 sek. i databasen).

## Sådan tester du
1. **Invitation:**
   - Log ind som admin, og åbn *Brugere* → *Invitér bruger*.
   - Udfyld med en testadresse, og kopiér linket.
   - Åbn linket i et privat vindue, og vælg en adgangskode. Du er nu logget ind som den nye bruger.
2. **Rolle og deaktivering:**
   - Som admin: sæt den nye bruger til *Læseadgang*. Brugeren kan nu ikke rette noget.
   - Sæt derefter brugeren til *Deaktiveret*. Brugeren bliver logget ud og kan ikke logge ind igen.
3. **Overdrag:** gør en testbruger til kundeansvarlig for et par kunder. Klik *Overdrag* og vælg dig selv. Tjek *Mine kunder*.
4. **Glemt adgangskode:**
   - Klik *Glemt adgangskode?* på login-siden.
   - Lokalt lander mailen i Mailpit på http://127.0.0.1:54324.

Automatiske tests: `npm test` (192 unit- og databasetests) og `npx playwright test` (browsertests på computer og mobil).

## Før systemet sættes i drift
I Supabase skal fire ting stå rigtigt (README 4.1 og `docs/brugere.md`):
- *Allow new users to sign up* til
- *Confirm email* fra
- redirect-URL til jeres domæne
- SMTP sat op

## Kendte begrænsninger
- **Deaktiverede brugere** har stadig et login i Supabase, men systemet afviser dem. Login kan slettes helt i Supabase, hvis det ønskes. Historikken bevares.
- **Glemt adgangskode** kræver SMTP i drift.
- **Invitationsmailen sendes fra admins eget mailprogram,** ikke af systemet. Det er bevidst: så skal systemet ikke have adgang til at sende mails i firmaets navn.
- **Én rolle pr. bruger** gælder for hele systemet. Man kan ikke begrænse en sælger til at se bestemte kunder eller markeder.
