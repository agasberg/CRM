# Arkitekturoversigt

Til en udvikler, der skal overtage systemet. Brugerfladen er på dansk. Kode, kommentarer og database er på engelsk.

## Overblik

```
Browser / PWA
   │
   ▼
Next.js 16 (App Router) på Vercel, region fra1
   · Server Components læser data; Server Actions gemmer data
   · Supabase-klienten kører SOM DEN INDLOGGEDE BRUGER → RLS gælder altid
   │
   ▼
Supabase (Frankfurt): PostgreSQL + RLS · Auth (e-mail/adgangskode + obligatorisk TOTP-2FA) · Storage (privat)
```

## Vigtigste beslutninger

| Beslutning | Begrundelse |
|---|---|
| **Forretningsregler ligger i databasen** (CHECK-constraints, triggere, views) og valideres desuden med zod i `src/domain/` | Reglerne gælder også, hvis data ændres uden om appen. zod giver danske fejlbeskeder. |
| **Besøgslogikken findes kun ét sted:** SQL-funktionerne `app.next_visit` og `app.visit_state` samt viewet `organization_visit_status`. Undtagelsen "Ingen faste besøg" (`visit_policy = none`) giver tilstanden `exempt`. Rækkefølgen i "Forslag til kontakt" ligger i `src/domain/visits/suggestions.ts` | Filtrering og sortering ("forfalden", "aldrig besøgt øverst") sker i databasen. Postgres lægger kalendermåneder til med månedsslut-regel (31.01 + 1 md = 28./29.02). |
| **Adgangskontrol med row-level security** (`supabase/migrations/*_security.sql`) | Sikkerheden gælder, selv om frontend-koden har en fejl. Roller: `admin`, `sales`, `read_only`. |
| **2FA håndhæves i databasen:** `app.user_role()` returnerer null, medmindre brugeren har en godkendt app, sessionen er `aal2`, og koden er indtastet inden for `app.two_factor_days()` (30) dage | Data kan ikke læses uden kode, og et login holder højst 30 dage. Samme tal står i `src/lib/two-factor.ts` |
| **Soft delete** via `soft_delete_record()` / `restore_record()`. En trigger forhindrer direkte ændring af `deleted_at`. | Ens regler for alle tabeller. Sælgere kan kun slette egne poster. |
| **Ændringslog** via triggeren `app.log_change()` → `audit_log` (kun ændrede felter) | Automatisk og kan ikke glemmes. Kun admin kan læse den. |
| `created_by`/`updated_by` sættes af triggeren `app.set_audit_fields()` ud fra `auth.uid()` | Kan ikke forfalskes fra klienten. |
| **Login foregår i browseren** (Supabase-klient), ikke via en Server Action | Supabase' rate limiting virker så per brugerens IP i stedet for Vercels server-IP. |
| **Ingen komponentbibliotek.** Egne komponenter i `src/components/ui/` bygget på native HTML (`<select>`, `<dialog>`) | Færre afhængigheder og tastaturtilgængelighed uden ekstra arbejde. *Afviger fra oplægget i fase 0 (shadcn/ui).* |
| **Designtokens** kun i `src/theme/tokens.css`, eksponeret til Tailwind via `@theme` | Én kilde. `tests/unit/contrast.test.ts` tjekker WCAG AA-kontrast automatisk. |
| **Work Sans er selvhostet** (`src/app/fonts`, OFL) via `next/font/local` | Ingen kald til Google (GDPR). |
| **Cache Components er slået til** (standard i Next 16). Brugerdata hentes altid per request (`connection()` i `src/lib/supabase/server.ts`), og sider læser data inde i `<Suspense>` | Layout og menu vises med det samme. Data streames ind bagefter. |
| **PWA:** `src/app/manifest.ts` og `public/sw.js`, som kun cacher offline-siden | Appen kan installeres. Kundedata gemmes aldrig på enheden. |
| **Sikkerhedsheadere** (CSP, X-Frame-Options, HSTS …) i `next.config.ts` | Beskytter mod XSS og clickjacking. |

## Datamodel

Alle forretningstabeller har `id uuid`, `created_at/by`, `updated_at/by` og `deleted_at/by`.

| Tabel | Indhold |
|---|---|
| `app_users` | Bruger, rolle og aktiv. Oprettes automatisk ud fra `auth.users`. Rollen styres via `app_metadata.role`. |
| `organizations` | Kundekort. Påkrævet: navn, status, klasse og ansvarlig. `registration_number` (CVR/reg.nr.) er unik pr. land. Beløb har valuta (domænet `currency_code`). Rullende salg 12/24/36 mdr. har `sales_as_of` og `sales_source` (manual/import/erp). |
| `contacts` | Kontaktpersoner (højst én primær pr. kunde, styret af en trigger). |
| `interactions` (+ `interaction_contacts`, `interaction_emails`) | Tidslinje. Typen `physical_visit` styrer besøgsuret. |
| `planned_visits` | Planlagte besøg. Status: planned, completed eller cancelled. |
| `sales_cases` | Salgssager med pipeline-regler som CHECK-constraints (samme regler i `src/domain/sales/schema.ts`). Databasen tillader DKK/SEK/NOK/EUR/GBP, brugerfladen kun DKK i v1. Flytning mellem faser sker med `moveSalesCase`, der kun beder om de felter, den nye fase kræver. |
| `documents` | Alle filer (privat bucket `documents`, sti `<kunde>/<dokument>/<fil>`). `upload_status` er `pending`, indtil serveren har tjekket indholdet. |
| `tasks` | Påmindelser (Ring / Send e-mail / Send tilbud / Andet) med dato, evt. klokkeslæt, kontakt og udført-tidspunkt. |
| `settings` | Én række: besøgsintervaller, filstørrelse og opbevaringstider. |
| `import_batches` | Én række pr. import: fil, faneblade, valg, tællere, fejlrapport. Kunder og interaktioner fra en import har `import_batch_id`, så importen kan rulles tilbage (`rollback_import`). |
| `audit_log` | Ændringslog. |

Views (med `security_invoker`, så RLS gælder): `organization_visit_status`, `organization_overview`.

## Import (fase 2)

| Del | Hvor | Hvad |
|---|---|---|
| Læsning af fil | `src/domain/import/read-file.ts` | Læser .xlsx (exceljs) og .csv (papaparse) i browseren |
| Kolonnekobling | `src/domain/import/fields.ts` | Felter og kendte kolonnenavne (`aliases`). Nye navne tilføjes her |
| Værdier | `src/domain/import/values.ts` | Lande, beløb, datoer, adresser og træsorter |
| Rækker | `src/domain/import/rows.ts` | Bygger og validerer en kunde pr. række (samme zod-skema som formularen) |
| Dubletter | `src/domain/import/duplicates.ts` + SQL `find_duplicate_candidates` | Navnenormalisering findes både i TS og SQL og testes mod hinanden |
| Gem | `src/app/(app)/import/actions.ts` → SQL `import_organization_rows` | Serveren validerer hver række igen. Én transaktion pr. portion på 200 rækker |

## Filer og e-mail (fase 3)

1. `prepareUpload` (server) tjekker filtype og størrelse, opretter dokumentrækken (`pending`) og et signeret upload-link.
2. Browseren sender filen direkte til Supabase Storage. Det omgår Vercels grænse på 4,5 MB pr. request.
3. `finalizeUpload` (server) henter filen og tjekker de første bytes mod filtypen (`src/domain/documents/file-types.ts`). Den beregner SHA-256 og markerer filen `ready`.
4. Er det en .msg/.eml, læses den med `@kenjiuno/msgreader` / `postal-mime` (`src/domain/documents/email.ts`). SQL-funktionen `create_email_interaction` laver interaktionen og kobler kontakter ud fra e-mailadresser.
5. Download sker med signerede links, der udløber efter 60 sekunder.

Interaktioner gemmes med SQL-funktionen `save_interaction`: interaktion + kontakter i én transaktion, og kontakter skal høre til samme kunde.

## Forsiden "I dag" (fase 4)

`src/lib/data/dashboard.ts` henter alt til forsiden i én omgang (parallelle forespørgsler, RLS gælder). Kalenderen er almindelige links med `?maaned=` og `?dag=`, så den virker uden JavaScript og kan bogmærkes. Et logget fysisk besøg kan gennemføre et planlagt besøg i samme transaktion (`save_interaction(..., p_complete_planned_visit_id)`).

**Bemærk om Next.js 16:** sider, man har forladt, bliver liggende skjult i siden (React Activity). Browsertests skal derfor vente på, at den nye side er vist, før de søger efter elementer.

## Backup, oprydning og GDPR (fase 6)

| Del | Hvor |
|---|---|
| Backup / gendannelse | `scripts/backup.mts`, `scripts/restore.mts` (fælles: `scripts/lib/backup-common.mts`). Formatet er `tar.gz` med `data.sql`, `settings.sql`, `schema-public.sql`, `files/` og `manifest.json`, krypteret med AES-256-GCM |
| Natligt job | `.github/workflows/nightly.yml` (backup → `scripts/maintenance.mts` → SQL `run_maintenance()`) |
| Test af gendannelse | `scripts/test-backup-restore.sh` |
| GDPR | SQL `anonymize_contact`, `delete_contact_permanently`, `app.scrub_audit_log`. Eksport i `src/lib/data/export.ts` og `src/app/api/eksport/*` |
| Admin-sider | `/papirkurv`, `/aendringslog`, `/indstillinger` |

## Flytning til anden PostgreSQL-udbyder

Skemaet ligger i `supabase/migrations/` som almindelig SQL. Det Supabase-specifikke er:
- `auth.uid()`, `auth.jwt()`, `auth.users` og `auth.mfa_factors` (login), samlet i rollefunktionerne i `app`-skemaet.
- `storage.objects` og `storage.buckets` (filer), samlet i én migrering.
- Rollerne `authenticated` og `anon`.

## Tests

| Mappe | Tester | Kræver |
|---|---|---|
| `tests/unit` | Formatering, validering, URL-parametre og farvekontrast | Intet |
| `tests/db` | Besøgsregler (månedsskift, skudår, klasseskift, aflysning), RLS-roller, 2FA, soft delete, ændringslog og pipeline-regler | Lokal database |
| `tests/e2e` | Login, opret/ret/slet kunde, filtre, på desktop og mobil | Bygget app og demodata |

CI (`.github/workflows/ci.yml`) kører lint, typer, unit- og databasetests og build ved hvert push.
