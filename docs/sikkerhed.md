# Sikkerhedsgennemgang (fase 6)

Gennemgået december 2026. Til udviklere og den, der godkender systemet.

## Gennemgang

| Område | Status | Hvordan |
|---|---|---|
| **Adgangskontrol** | ✅ | Row-level security på **alle** tabeller. Et automatisk test fejler, hvis en ny tabel mangler RLS. Views kører med kaldende brugers rettigheder (`security_invoker`), og det testes også. Rollerne testes i `tests/db/security.test.ts` |
| **Anonym adgang** | ✅ | Rollen `anon` har ingen rettigheder til nogen tabel (testet). Alle sider kræver login (`src/proxy.ts`), og databasen tjekker igen |
| **2FA** | ✅ | Obligatorisk TOTP for alle. Databasen giver kun data, når brugeren har en godkendt app, og login er sket med kode (aal2) inden for de sidste 30 dage. Også selv om frontend omgås. Admin kan nulstille en andens 2FA (ikke sin egen) |
| **Login / brute force** | ✅ | Login sker direkte mod Supabase, så rate limiting gælder pr. brugerens IP. Adgangskodekrav: 10+ tegn, store og små bogstaver og tal. Ingen kan oprette sig selv: et login kræver en gyldig invitation, og det tjekkes i databasen (fase 10) |
| **Serverhandlinger** | ✅ | Alle tjekker login/rolle (`requireWriter`/`requireAdmin`/`getCurrentUser`) og validerer input med zod. Databasen validerer igen med CHECK-constraints |
| **SQL injection** | ✅ | Ingen sammensatte SQL-strenge i appen (PostgREST med parametre). Dynamisk SQL i databasen bruger `format(%I)` mod en fast liste af tabeller. Alle `security definer`-funktioner har fast `search_path` (testet) |
| **XSS** | ✅ | React escaper al output, og `dangerouslySetInnerHTML` bruges ingen steder. E-mails vises kun som tekst (HTML omdannes til tekst). Weblinks på kundekort kræver http(s) |
| **CSRF** | ✅ | Next.js Server Actions kræver POST og tjekker Origin mod Host. Cookies er SameSite=Lax |
| **Open redirect** | ✅ | `next`-parameteren efter login accepterer kun interne stier (testet) |
| **Filupload** | ✅ | Liste over tilladte filtyper, max-størrelse og kontrol af filens første bytes på serveren. Forklædte filer afvises og slettes. Filnavne renses. Privat lager. Signerede downloadlinks (60 sek.) |
| **Sikkerhedsheadere** | ✅ | CSP, X-Frame-Options DENY, HSTS, nosniff, Referrer-Policy, Permissions-Policy (`next.config.ts`) |
| **Hemmeligheder** | ✅ | Ingen nøgler i koden (gennemsøgt). `.env.local` er udelukket fra git. Den hemmelige Supabase-nøgle bruges kun af scripts og GitHub Actions, aldrig af hjemmesiden |
| **Afhængigheder** | ✅ | `npm audit` i CI stopper ved høj risiko, og Dependabot laver månedlige opdateringer. `uuid` i exceljs er tvunget til en rettet version |
| **Ændringslog** | ✅ | Automatisk på databaseniveau og kan ikke ændres via API'et. Persondata fjernes ved anonymisering og sletning |
| **Backup** | ✅ | Natlig, krypteret (AES-256-GCM), hos en anden udbyder. Gendannelse er afprøvet (`scripts/test-backup-restore.sh`) |

## Kendte og accepterede risici

| Risiko | Vurdering | Mulig forbedring |
|---|---|---|
| CSP tillader `'unsafe-inline'` scripts (Next.js' egne inline-scripts) | Lav, da der ikke er indsprøjtningsvej for HTML (se XSS) | CSP med nonce via `src/proxy.ts` |
| Login-cookies kan læses af JavaScript (krævet af Supabase' klient) | Lav, af samme grund | – |
| Sessioner varer, indtil brugeren logger ud (fornyes automatisk) | Middel ved en mistet, ulåst bærbar | Supabase Pro: *Time-box user sessions* eller *Inactivity timeout* (Dashboard → Authentication → Sessions) |
| Den natlige backup dannes på GitHubs servere (USA) | Se `docs/gdpr.md` | Self-hosted runner i EU |
| Rate limiting på andet end login | Lav: alle andre handlinger kræver login | Vercel Firewall / WAF-regler |

## Tjekliste ved idriftsættelse

- [ ] Supabase: *Allow new users to sign up* **til** (nødvendigt for invitationer; databasen afviser alle uden gyldig invitation, se `docs/brugere.md`), *Confirm email* fra, TOTP **til**, adgangskodekrav som ovenfor, SMTP sat op
- [ ] Supabase: *Rate limits* gennemgået (standard: 30 login-forsøg pr. 5 min. pr. IP)
- [ ] Supabase og Vercel: databehandleraftaler accepteret
- [ ] Den første admin har sat 2FA op ved første login (det sker automatisk)
- [ ] `BACKUP_ENCRYPTION_KEY` gemt i adgangskodemanager **og** på papir
- [ ] Første natlige backup kørt grønt, og en gendannelsestest udført (`docs/drift.md` afsnit 5)
