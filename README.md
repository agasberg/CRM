# CRM

Internt CRM til salgsarbejdet: kunder, kontaktpersoner, interaktioner, besøgsplanlægning efter kundeklasse og pipeline.

- **Brugerflade:** dansk. **Kode, kommentarer og database:** engelsk.
- **Teknik:** Next.js (TypeScript) · PostgreSQL via Supabase (EU) · hosting på Vercel (EU).
- **Dokumentation:** [docs/plan.md](docs/plan.md) (faseplan og aftalte ændringer) · [docs/arkitektur.md](docs/arkitektur.md) (opbygning og beslutninger) · [docs/fase-1.md](docs/fase-1.md), [docs/fase-2.md](docs/fase-2.md), [docs/fase-3.md](docs/fase-3.md), [docs/fase-4.md](docs/fase-4.md) og [docs/fase-5.md](docs/fase-5.md) (status og test pr. fase).
  En drift-guide for ikke-teknikere og en GDPR-pakke kommer i fase 6.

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

Hemmeligheder ligger aldrig i koden. `.env.local` er udelukket fra git.

## 4. Sæt systemet i drift (første gang)

1. **GitHub:** Opret en konto og en *privat* repo, fx `crm`. Læg koden op (`git remote add origin …` og `git push -u origin main`).
2. **Supabase:** Opret et projekt. Vælg regionen *Central EU (Frankfurt)*, vælg en stærk databaseadgangskode, og gem den i en adgangskodemanager.
   - Kør databaseskemaet:
     ```bash
     npx supabase login
     npx supabase link --project-ref <projekt-id>
     npx supabase db push
     ```
   - *Authentication → Sign In / Providers:* slå "Allow new users to sign up" **fra**. Slå *TOTP (MFA)* til.
   - *Authentication → URL Configuration:* sæt Site URL til Vercel-adressen.
   - *Authentication → SMTP:* indtast firmaets SMTP-oplysninger (kræves for mails om nulstilling af adgangskode).
3. **Vercel:** *Add New Project* → vælg GitHub-repoen. Under *Settings → Functions* vælges regionen **Frankfurt (fra1)**. Under *Environment Variables* indsættes de tre `NEXT_PUBLIC_…`-variabler. Tryk *Deploy*.
4. **Første bruger:** Kør `npm run user:create -- --email din@firma.dk --name "Dit Navn" --role admin` på din computer med produktionens URL og secret key i miljøet. Log ind, og skift adgangskoden under *Min konto*.

Herefter deployer Vercel automatisk, hver gang der lægges ny kode på `main`.
Ændringer i databasen lægges ud med `npx supabase db push`.

## 5. Mappestruktur

```
supabase/migrations/   Databaseskema som nummererede SQL-filer (kan køres på enhver PostgreSQL)
src/app/               Sider (adresserne er på dansk: /kunder, /konto …)
src/components/        Genbrugelige komponenter (ui/ = designsystemet)
src/domain/            Forretningsregler og validering
src/lib/               Database-adgang, login, formatering
src/theme/tokens.css   ALLE farver og designværdier
src/i18n/da.ts         Danske tekster for databaseværdier
src/config/app.ts      App-navn, logo, tidszone
tests/                 unit/ · db/ (databaseregler og sikkerhed) · e2e/ (browser)
scripts/               Opret bruger, demodata, ikoner
docs/                  Dokumentation
```
