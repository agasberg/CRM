# Fase 6: status

Systemet kører stadig kun som test-version lokalt. Alt nedenfor er afprøvet lokalt og klar til at blive sat i drift (README afsnit 4).

## Hvad er lavet

**Backup og gendannelse** (løsning 1: S3-kompatibelt lager hos en anden udbyder i EU)
- `npm run backup`:
  - tager database (app-data, logins og 2FA, indstillinger) og alle uploadede filer
  - pakker og krypterer dem (AES-256-GCM med jeres egen nøgle)
  - lægger dem i et S3-kompatibelt lager (Hetzner, Backblaze, Scaleway, AWS …)
  - sletter backups ældre end 35 dage.
- `npm run restore`:
  - viser backups (`--list`)
  - gendanner fra lageret eller en fil til et **tomt** projekt og tjekker filernes kontrolsum
  - nægter at overskrive en database med kunder.
- **Natligt job** på GitHub (`.github/workflows/nightly.yml`): backup kl. 02.17 og derefter oprydning. Det er slået fra, indtil I opretter lageret og sætter `BACKUP_ENABLED`. GitHub mailer ved fejl.
- **Afprøvet gendannelse** (`bash scripts/test-backup-restore.sh`): backup → hele databasen slettet → gendannet.
  - Resultatet er identisk: 130 kunder, 127 kontakter, 71 interaktioner, 36 salgssager, 15 påmindelser, dokumenter og filer, brugere og logins, ændringslog og indstillinger.
  - Login virker bagefter.
  - Testen fandt to fejl i backuppen, som nu er rettet: kundedata kom ikke med, og indstillingerne gav en ekstra logpost.

**Natlig oprydning** (`npm run maintenance`)
- Sletter endeligt det, der har ligget i papirkurven længere end indstillingen (30 dage), inklusive filerne.
- Sletter halvfærdige uploads og ændringslog ældre end indstillingen (24 måneder).
- Kører som script i stedet for en databaseplanlægger, så databasen kan flyttes til enhver PostgreSQL.

**GDPR**
- **Eksport:** *Eksportér* på kundekortet og *GDPR → Hent eksport* ved hver kontaktperson giver en JSON-fil med alle oplysninger. Eksporten logges.
- **Anonymisering** af en kontaktperson fjerner navn, e-mail, telefoner, titel og noter, også fra ændringsloggen, men tidslinjen bevares.
- **Permanent sletning** (kun admin).
- Dialogen viser de interaktioner, personen er koblet til, så fritekst kan gennemgås.
- **Papirkurv** (admin): se og gendan slettede poster.
- **Ændringslog** (admin): hvem har oprettet, ændret, slettet, eksporteret og anonymiseret, med historik pr. post.
- **GDPR-dokumentation:** `docs/gdpr.md` (data, formål, databehandlere, adgang, opbevaring, rettigheder, brud).

**Sikkerhed** (`docs/sikkerhed.md`)
- Gennemgang af adgangskontrol, login, input, uploads, headere, hemmeligheder og afhængigheder.
- Nye automatiske kontroller:
  - alle tabeller har RLS
  - alle `security definer`-funktioner har fast `search_path`
  - den anonyme rolle kan intet læse
  - alle views bruger kaldende brugers rettigheder.
- `npm audit` i CI og Dependabot (månedlige opdateringer).
- Administrationspunkterne i menuen vises kun for admin.
- Hentning af dokumenter kræver nu eksplicit login (databasen beskyttede den allerede).
- `vercel.json` låser serverfunktionerne til Frankfurt.

**Dokumentation**
- `docs/drift.md`: drift for ikke-teknikere.
- README afsnit 4: guide til idriftsættelse trin for trin.
- `docs/gdpr.md` og `docs/sikkerhed.md`.

## Automatiske tests

- `npm test`: 150 tests. Nye: anonymisering og sletning uden persondata i loggen, rettigheder, natlig oprydning og sikkerhedskontrollerne af skemaet.
- `npm run test:e2e`: 16 klik-tests. Ny: eksport, anonymisering, papirkurv og ændringslog.
- `bash scripts/test-backup-restore.sh`: hele gendannelsen lokalt.

## Kendte mangler og bemærkninger

- **GitHub i USA:** den natlige backup dannes kortvarigt på GitHubs servere, typisk i USA, før den krypteres. Det er beskrevet i `docs/gdpr.md`, og det kan flyttes til en server i EU, hvis I ønsker det.
- **Fritekst** i referater og e-mails anonymiseres ikke automatisk. Den skal gennemgås i hånden (dialogen viser hvor).
- **Uploadede dokumentfiler** er ikke med i JSON-eksporten. De hentes fra kundekortet.
- **Accepterede mindre risici** står i `docs/sikkerhed.md`, fx CSP med `unsafe-inline` og at 2FA er valgfri.
