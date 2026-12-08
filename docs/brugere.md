# Brugere – guide for administratorer

Alt om brugere klares under menupunktet **Brugere**. Det ses kun af administratorer.

## Roller

| Rolle | Må |
|---|---|
| **Admin** | Alt: rette kunder og salg, importere, se ændringslog og papirkurv, styre brugere og indstillinger |
| **Sælger** | Se og rette kunder, kontakter, besøg, påmindelser og pipeline |
| **Læseadgang** | Se alt, men ikke rette. Kan gemme sine egne visninger |

Der skal altid være mindst én aktiv admin. Systemet forhindrer, at den sidste admin fjernes. Man kan heller ikke fjerne sin egen admin-adgang eller deaktivere sig selv.

## Invitér en ny kollega
1. *Brugere* → **Invitér bruger**. Skriv navn, e-mail og rolle.
2. Du får et **invitationslink**. Kopiér det, eller klik *Send som e-mail* (åbner dit eget mailprogram).
3. Kollegaen åbner linket, vælger en adgangskode og er klar. Bed dem slå 2-trinsbekræftelse til under *Min konto*.

Om linket:
- Det virker i 14 dage og kun én gang, og kun for den e-mail, der er inviteret.
- Under *Åbne invitationer* kan du lave et **Nyt link** (det gamle holder op med at virke) eller **Træk tilbage**.
- Linket er hemmeligt. Send det kun til personen selv.
- Det er ikke muligt at oprette en bruger uden invitation, heller ikke hvis man kender adressen på siden. Det kontrolleres i databasen.

## Ret en bruger
Klik **Rediger** ud for brugeren. Her kan navn, rolle og adgang (Aktiv / Deaktiveret) ændres.

Listen viser også, hvornår brugeren sidst var logget ind, om 2-trinsbekræftelse er slået til, og hvor mange kunder de er ansvarlige for.

## Når en kollega stopper
1. Klik **Overdrag** ud for kollegaen, og vælg hvem der overtager. Det flytter:
   - kunder (kundeansvarlig)
   - åbne påmindelser, der hører til en kunde
   - åbne salgsmuligheder
   - planlagte besøg

   Lukkede salg og loggede besøg bliver stående på den, der lavede dem.
2. Klik **Rediger** → *Adgang: Deaktiveret* → *Gem*.

Personen kan derefter ikke se noget i systemet. Slet ikke brugeren: historikken viser, hvem der gjorde hvad. En deaktiveret bruger kan aktiveres igen.

## Sprog
Hver bruger vælger selv dansk eller engelsk under **Min konto → Sprog** eller på login-siden. Valget gemmes på brugeren og følger dem på alle enheder. Første gang bruges browserens sprog. Kundedata (navne, noter osv.) vises, som de er skrevet.

Invitationsmailen, som du sender fra dit eget mailprogram, er på dit sprog. Mailen til *Glemt adgangskode* er på både dansk og engelsk.

## Glemt adgangskode
Brugeren klikker **Glemt adgangskode?** på login-siden og får en mail med et link. Linket fører til en side, hvor de vælger en ny adgangskode.

Det kræver, at SMTP er sat op i Supabase (se nedenfor).

## Opsætning i Supabase (én gang, af udvikler)
Under *Authentication*:

| Indstilling | Værdi | Hvorfor |
|---|---|---|
| *Allow new users to sign up* | **Til** | Ellers kan invitationer ikke bruges. Databasen afviser alle uden gyldig invitation |
| *Confirm email* | Fra | Invitationslinket er hemmeligt og sendt til personens e-mail |
| *URL Configuration → Redirect URLs* | `https://<jeres-domæne>/**` | Linket i *Glemt adgangskode*-mailen skal pege på CRM'et |
| *SMTP* | Firmaets mailserver eller en EU-mailudbyder | Uden SMTP sender Supabase kun få mails i timen, og kun til teamets egne adresser |

Kommandoen `npm run user:create` virker stadig, fx til den allerførste admin.
