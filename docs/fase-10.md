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

## Tilføjet: 2FA for alle (december 2026)

**Nyt**
- Alle brugere skal logge ind med adgangskode og en kode fra en godkendelses-app. En ny bruger (eller en, hvis 2FA er nulstillet) sætter appen op lige efter adgangskoden.
- Browseren husker login i 30 dage. Derefter, eller efter *Log ud*, skal både adgangskode og kode bruges igen. Databasen giver ingen data uden en kode fra de sidste 30 dage (`supabase/migrations/20261217000001_mandatory_2fa.sql`).
- *Min konto → Skift til ny telefon*. 2FA kan ikke slås fra.
- *Brugere → Nulstil 2FA* (admin, ikke for sig selv). Brugeren logges ud alle steder. Står i ændringsloggen.
- *Glemt adgangskode* kræver også koden fra appen (Supabase kræver det for brugere med 2FA).
- `npm run user:reset-2fa -- --email …` til den eneste admin, der har mistet telefonen.
- Admin er også sælger: kan have egne kunder, være kundeansvarlig og få kunder overdraget. Det står nu i rollebeskrivelserne.

**Sådan tester du**
1. Invitér en kollega. Åbn linket i et privat vindue, vælg adgangskode, og scan QR-koden med fx Microsoft Authenticator. Skriv koden. Du er inde.
2. Log ud og ind igen: nu beder systemet kun om koden efter adgangskoden.
3. Som admin: *Brugere → Nulstil 2FA* ud for kollegaen. Kollegaen bliver logget ud og skal sætte en ny app op ved næste login.
4. *Min konto → Skift til ny telefon*: scan den nye QR-kode. Koder fra den gamle telefon virker ikke længere.

**Vigtigt ved idriftsættelse:** den første admin (oprettet med `npm run user:create`) sætter 2FA op ved første login. Hav telefonen klar.

**Testene:** Klik-testene giver demo-brugerne en ny app før hver kørsel (`tests/e2e/global-setup.ts`). Har du selv sat en app op for `admin@example.com` lokalt, holder den op med at virke efter en testkørsel. Koden findes i `tests/e2e/.auth/totp.json`.
