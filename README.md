# CRM

Internt CRM til salgsarbejdet: kunder, kontaktpersoner, interaktioner, besøgsplanlægning efter kundeklasse og pipeline.

- **Brugerflade:** dansk. **Kode, kommentarer og database:** engelsk.
- **Teknik:** Next.js (TypeScript) · PostgreSQL via Supabase (EU) · hosting på Vercel (EU).
- **Til ejeren:** [docs/drift.md](docs/drift.md) (drift for ikke-teknikere: backup, gendannelse, opdateringer, brugere) · [docs/gdpr.md](docs/gdpr.md) (GDPR-dokumentation) · [docs/sikkerhed.md](docs/sikkerhed.md) (sikkerhedsgennemgang).
- **Dokumentation:** [docs/plan.md](docs/plan.md) (faseplan og aftalte ændringer) · [docs/arkitektur.md](docs/arkitektur.md) (opbygning og beslutninger) · [docs/fase-1.md](docs/fase-1.md), [docs/fase-2.md](docs/fase-2.md), [docs/fase-3.md](docs/fase-3.md), [docs/fase-4.md](docs/fase-4.md), [docs/fase-5.md](docs/fase-5.md) og [docs/fase-6.md](docs/fase-6.md) (status og test pr. fase).

---

## 1. Hvad skal man have

| Til | Konto / program | Pris (ca.) |
|---|---|---|
| Kildekoden | GitHub-konto (privat repo) | Gratis |
| Database, login, filer | Supabase, projekt i region **Central EU (Frankfurt)** | Pro-plan, 25 USD/md |
| Hosting | Vercel, funktioner i region **fra1 (Frankfurt)** | Pro-plan, 20 USD/md |
| Lokal udvikling | Node.js 22, Docker Desktop | Gratis |

## 2. Kør systemet lokalt (udvikler)

```bash
npm install
npm run db:start          # starter lokal database i Docker (første gang tager det et par minutter)
cp .env.example .env.local
npx supabase status       # kopiér "Publishable key" og "Secret key" ind i .env.local
npm run db:seed-dev       # 130 opdigtede kunder + brugerne admin@example.com / Admin12345 og saelger@example.com / Saelger12345
npm run dev               # åbn http://localhost:3000
```

Nyttige kommandoer:

| Kommando | Gør |
|---|---|
| `npm run db:reset` | Sletter den lokale database og bygger den op igen fra `supabase/migrations/` |
| `npm run db:types` | Opdaterer TypeScript-typer efter en ændring i databasen |
| `npm test` | Alle unit- og databasetests (kræver `db:start`) |
| `npm run test:e2e` | Klik-tests i browser på desktop og mobil (kræver `npm run build` og demodata) |
| `npm run lint` / `npm run typecheck` | Kodekvalitet |
| `npm run user:create -- --email x@firma.dk --name "Navn" --role admin` | Opretter en bruger |
| `npm run backup` / `npm run restore -- --list` / `npm run maintenance` | Backup, gendannelse og natlig oprydning (se `docs/drift.md`) |
| `bash scripts/test-backup-restore.sh` | Afprøver backup → tom database → gendannelse lokalt |
| `npx tsx scripts/generate-import-sample.mts` | Laver eksempelfilen `tests/fixtures/import-eksempel.xlsx` til importen |

## 3. Miljøvariabler

Se [.env.example](.env.example). Kort fortalt:

| Navn | Hemmelig? | Hvor bruges den |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Nej | Appen |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Nej (databasen er beskyttet af RLS) | Appen |
| `SUPABASE_SECRET_KEY` | **Ja, fuld adgang** | Kun scripts (opret bruger, backup). Aldrig i Vercel. |
| `NEXT_PUBLIC_APP_NAME` | Nej | Navnet i appen |
| `DATABASE_URL` | **Ja** | Kun tests og backup-scripts |
| `GEOCODER_URL`, `GEOCODER_EMAIL` | Nej | Adressesøgning til kortet. Tom = OpenStreetMap (se `docs/fase-13.md`) |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` | Nej | Kortbilleder. Tom = OpenStreetMap |

Hemmeligheder ligger aldrig i koden. `.env.local` er udelukket fra git.

## 4. Sæt systemet i drift (første gang)

Ca. 1–2 timer. Tag punkterne i rækkefølge, og sæt kryds i tjeklisten i `docs/sikkerhed.md`.

### 4.1 Supabase (database, login, filer)
1. Opret en organisation på supabase.com og vælg **Pro**-planen (daglige backups, ingen pause).
2. *New project*: region **Central EU (Frankfurt)**. Gem databaseadgangskoden i adgangskodemanageren.
3. Læg databaseskemaet ind fra din computer:
   ```bash
   npx supabase login
   npx supabase link --project-ref <projekt-id>
   npx supabase db push
   ```
4. **Authentication → Sign In / Providers:** slå *Allow new users to sign up* **til**. Det er sikkert: databasen afviser alle, der ikke har en gyldig invitation (se `docs/brugere.md`). Lad *Email* være slået til. Slå *Confirm email* fra (invitationslinket er hemmeligt og bekræfter allerede e-mailen).
5. **Authentication → Multi-Factor:** slå *TOTP (App Authenticator)* til. Alle brugere skal bruge 2FA, og browseren husker login i 30 dage (styres af databasen, ikke af en indstilling her).
6. **Authentication → Policies / Password:** minimumslængde 10, krav om små og store bogstaver og tal.
7. **Authentication → URL Configuration:** *Site URL* = jeres adresse (fx `https://crm.firma.dk`). Under *Redirect URLs* tilføjes `https://crm.firma.dk/**` (bruges af *Glemt adgangskode*).
8. **Authentication → SMTP:** mails sendes gennem **Resend** (resend.com). De bruges til *Glemt adgangskode*. Uden SMTP sender Supabase kun få mails i timen.
   - Opret en konto hos Resend, og accepter deres databehandleraftale (DPA). Gratis-niveauet er rigeligt (få mails om måneden).
   - *Domains → Add domain:* brug et underdomæne, fx `mail.firma.dk`, og vælg regionen **Ireland (eu-west-1)**, så mails sendes fra EU.
   - Jeres IT lægger de **SPF- og DKIM-poster**, Resend viser, på domænet. Vent, til Resend skriver *Verified*.
   - *API Keys → Create:* tilladelse **Sending access**, kun til det domæne.
   - I Supabase: slå *Custom SMTP* til. Host `smtp.resend.com`, port `465`, brugernavn `resend`, adgangskode = API-nøglen. Afsender fx `crm@mail.firma.dk`, navn `VTI CRM`.
   - Brug ikke en almindelig Microsoft 365-postkasse: Supabase logger ind med brugernavn og adgangskode, som Microsoft er ved at udfase for Exchange Online, og adgangskoden til en rigtig postkasse ville ligge hos Supabase.
   **Authentication → Emails → Reset password:** emne `Nulstil din adgangskode / Reset your password`, og indsæt indholdet af `supabase/templates/recovery.html` (mailen er på dansk og engelsk).
9. **Organization → Legal:** accepter databehandleraftalen (DPA).
10. Notér fra *Project Settings → API*: *Project URL*, *publishable key* og *secret key*. Notér fra *Database → Connect*: connection string (*Session pooler*).

### 4.2 Vercel (hjemmesiden)
1. Log ind på vercel.com med GitHub, vælg **Pro**, og *Add New Project* → repoen **CRM**. Regionen er låst til Frankfurt i `vercel.json`.
2. *Environment Variables*: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` og evt. `NEXT_PUBLIC_APP_NAME`. Den hemmelige nøgle skal **ikke** ind i Vercel.
3. *Deploy*. Tilføj evt. eget domæne under *Domains*. Accepter DPA under *Settings → Legal*.

### 4.3 Første bruger
```bash
NEXT_PUBLIC_SUPABASE_URL=<project url> SUPABASE_SECRET_KEY=<secret key> \
  npm run user:create -- --email din@firma.dk --name "Dit Navn" --role admin
```
Log ind med den midlertidige adgangskode, og sæt 2FA op med en godkendelses-app (det kræves af alle). Skift derefter adgangskoden under *Min konto*.

### 4.4 Natlig backup til en anden udbyder
1. Opret et S3-kompatibelt lager i EU, fx **Hetzner Object Storage** eller **Backblaze B2 (EU)**. Lav en privat bucket, fx `crm-backup`, og en adgangsnøgle, der kun har adgang til den bucket.
2. Lav en lang krypteringsnøgle (20+ tegn), og gem den i adgangskodemanageren **og** på papir.
3. GitHub → repoen → *Settings → Secrets and variables → Actions*:
   - **Secrets:** `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` og `BACKUP_ENCRYPTION_KEY`.
   - **Variables:** `BACKUP_ENABLED` = `true`. Det slår også den natlige placering af kunder på kortet til. Sæt gerne variablen `GEOCODER_EMAIL` til en fælles IT-adresse.
4. *Actions → Natlig backup og oprydning → Run workflow*, og tjek at kørslen bliver grøn.
5. Lav en gendannelsestest som beskrevet i `docs/drift.md` afsnit 5.

### 4.5 Import af jeres kunder
Log ind → **Import** → vælg jeres Excel-ark (se `docs/fase-2.md`).

### 4.6 Jeres konkurrenter
**Indstillinger → Konkurrenter:** ret pladsholderne *Konkurrent 1–5* til de rigtige navne, og tilføj resten (se `docs/fase-14.md`).

Herefter lægger Vercel automatisk ny kode i drift, hver gang der kommer kode på `main`. Ændringer i databasen lægges ud med `npx supabase db push`, efter en manuel backup.

## 5. Mappestruktur

```
supabase/migrations/   Databaseskema som nummererede SQL-filer (kan køres på enhver PostgreSQL)
src/app/[lang]/        Sider (adresserne er på dansk: /kunder, /konto … og er de samme på begge sprog)
src/components/        Genbrugelige komponenter (ui/ = designsystemet)
src/domain/            Forretningsregler og validering
src/lib/               Database-adgang, login, formatering
src/theme/tokens.css   ALLE farver og designværdier
src/i18n/da/  en/     ALLE tekster på dansk og engelsk, én fil pr. område (se docs/fase-12.md)
src/config/app.ts      App-navn, logo, tidszone
src/config/map.ts      Kortet: kortbilleder, startpunkt (se docs/fase-13.md)
tests/                 unit/ · db/ (databaseregler og sikkerhed) · e2e/ (browser)
scripts/               Opret bruger, demodata, ikoner
docs/                  Dokumentation
```
