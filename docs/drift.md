# Drift af CRM'et – guide for ikke-teknikere

Guiden er til dig, der bruger og ejer systemet. Afsnit mærket **(udvikler)** kræver en person, der kan køre kommandoer. Giv dem denne side.

---

## 1. Hvad kører hvor

| Del | Hvor | Hvad ligger der | Login |
|---|---|---|---|
| Hjemmesiden | **Vercel**, Frankfurt | Selve programmet, ingen kundedata | vercel.com |
| Database og filer | **Supabase**, Frankfurt | Alle kunder, kontakter, interaktioner, dokumenter og logins | supabase.com |
| Natlig ekstra backup | **S3-lager hos en anden udbyder i EU** (fx Hetzner) | Krypteret kopi af database og filer | hos udbyderen |
| Programkoden | **GitHub** (agasberg/CRM) | Koden og den natlige backup-kørsel. Ingen kundedata gemmes her | github.com |

Saml alle logins og nøgler i en adgangskodemanager (fx 1Password eller Bitwarden), som mindst to personer har adgang til.

---

## 2. Hverdag: der er intet, du skal gøre

- **Hver nat kl. 02.17** tager systemet en krypteret backup af database og filer og lægger den hos backup-udbyderen. Backups gemmes i 35 dage.
- Bagefter **ryddes der op**: poster, der har ligget i papirkurven i mere end 30 dage, slettes endeligt, og ændringslog ældre end 24 måneder slettes. Begge tider kan ændres under *Indstillinger*.
- **Supabase tager selv** en daglig backup, som gemmes i 7 dage (Pro-planen).
- **Går den natlige backup galt**, får GitHub-kontoens ejer automatisk en e-mail.

---

## 3. Fem minutter hver måned

1. **Kørte backuppen?** github.com → repoen CRM → fanen **Actions** → *Natlig backup og oprydning*. De seneste kørsler skal have et grønt flueben.
2. **Opdateringer:** under fanen **Pull requests** kommer der hver måned forslag til opdateringer fra *Dependabot*. Bed udvikleren om at gennemgå og godkende dem. Det tager typisk 15 minutter.
3. **Forbrug:** tjek i Supabase (*Usage*) og Vercel, at I er inden for planen.

---

## 4. Når noget er slettet eller gået galt

Vælg den første mulighed, der passer:

| Situation | Løsning | Hvem |
|---|---|---|
| En kunde, kontakt, interaktion, et dokument, en salgssag eller en påmindelse er slettet **inden for de seneste 30 dage** | Menuen **Papirkurv** → *Gendan* | Dig (admin) |
| Noget er blevet rettet forkert | **Ændringslog** viser, hvad der stod før, og hvem der ændrede det. Ret det tilbage i hånden | Dig (admin) |
| Hele databasen skal tilbage til et tidspunkt inden for de **seneste 7 dage** | Supabase → projektet → *Database* → *Backups* → vælg dag → *Restore*. **Alt** efter det tidspunkt forsvinder | Dig eller udvikler |
| Supabase-projektet er væk, eller der er brug for data **8–35 dage tilbage** | Gendan fra den natlige backup til et nyt projekt (se 5) | Udvikler |

---

## 5. Gendannelse fra den natlige backup (udvikler)

Procedure (afprøvet; se *Afprøvning* nederst):

1. Opret et **nyt** Supabase-projekt i regionen *Central EU (Frankfurt)*. Sæt det op som beskrevet i README afsnit 4, så tabellerne findes:
   ```bash
   npx supabase link --project-ref <nyt-projekt-id>
   npx supabase db push
   ```
2. Sæt miljøvariabler for det **nye** projekt: `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` og `SUPABASE_SECRET_KEY`. Sæt også backup-variablerne: `BACKUP_S3_*` og `BACKUP_ENCRYPTION_KEY` (fra adgangskodemanageren). Se `.env.example`.
3. Se hvilke backups der findes:
   ```bash
   npm run restore -- --list
   ```
4. Gendan den ønskede backup. Scriptet nægter, hvis databasen ikke er tom.
   ```bash
   npm run restore -- --key crm-backup-2026-12-01T01-17-03.tar.gz.enc
   ```
5. Sæt Vercels miljøvariabler (`NEXT_PUBLIC_SUPABASE_URL` og `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) til det nye projekt, og tryk *Redeploy*. Opdatér også GitHub-secrets for den natlige backup.
6. Log ind og tjek nogle kunder, dokumenter og tidslinjer. Brugernes adgangskoder og 2FA følger med.

Backuppen kan også hentes manuelt fra backup-udbyderens hjemmeside og gendannes med `--file <sti>`.

**Uden `BACKUP_ENCRYPTION_KEY` kan en backup ikke åbnes.** Opbevar nøglen i adgangskodemanageren og på papir et sikkert sted.

### Gendannelsestest hvert halve år (ca. 10 minutter, kan gøres af alle med adgang til GitHub)

GitHub → *Actions* → **Gendannelsestest** → **Run workflow**. Jobbet henter den nyeste backup, gendanner den i en midlertidig database på GitHubs egen maskine og sammenligner antallet af kunder, kontakter, filer osv. med driften. Driften bliver kun læst, aldrig ændret, og intet gemmes bagefter. Loggen viser kun antal, ingen navne. Små forskelle er normale, hvis der er rettet data siden backuppen.

Den fulde øvelse (udvikler, ca. 30 minutter): kør punkt 1–4 mod et midlertidigt test-projekt, tjek punkt 6, og slet så test-projektet.

Notér dato og resultat her:

| Dato | Backup | Resultat | Udført af |
|---|---|---|---|
| 01.12.2026 | lokal testbackup | OK: identisk (kunder, kontakter, interaktioner, salgssager, påmindelser, dokumenter og filer, brugere og logins, ændringslog, indstillinger); login virker | Udviklingsmiljø, `scripts/test-backup-restore.sh` |
| 16.12.2026 | lokal testbackup | Fejl fundet og rettet: eksempel-konkurrenterne fra en ny database stod i vejen. Derefter OK: identisk; login virker | Udviklingsmiljø, `scripts/test-backup-restore.sh` |

---

## 6. Opdateringer og fejlrettelser

- Ny kode på GitHub-grenen `main` bliver automatisk lagt i drift af Vercel efter få minutter. Først kører de automatiske tests (fanen *Actions*).
- **Fortryd en opdatering:** Vercel → projektet → *Deployments* → vælg den forrige version → **Instant Rollback**. Det kan du selv gøre.
- **Databaseændringer** lægges ud af udvikleren med `npx supabase db push`. Tag en manuel backup først: GitHub → Actions → *Natlig backup og oprydning* → **Run workflow**.

---

## 7. Brugere

| Opgave | Sådan |
|---|---|
| Ny kollega | Admin: *Brugere* → *Invitér bruger*. Send linket til kollegaen. Se `docs/brugere.md` |
| Kollega stopper | Admin: *Brugere* → *Overdrag* (kunder og åbent arbejde til en anden) → *Rediger* → *Adgang: Deaktiveret*. Slet ikke brugeren, da historikken viser hvem der gjorde hvad |
| Glemt adgangskode | Brugeren klikker *Glemt adgangskode?* på login-siden. Kræver at SMTP er sat op (README 4) |
| Mistet telefon med 2FA | En admin: *Brugere* → **Nulstil 2FA** ud for brugeren. Brugeren sætter en ny app op ved næste login. Er det den eneste admin: `npm run user:reset-2fa -- --email navn@firma.dk` (udvikler) |
| "Det er 30 dage siden …" ved login | Normalt: browseren husker 2FA-login i 30 dage. Log ind igen med adgangskode og kode |

---

## 8. Hvem kontakter man ved fejl

Udfyld tabellen, når systemet sættes i drift:

| Problem | Kontakt |
|---|---|
| Fejl i programmet, ønsker til ændringer | Ekstern udvikler: ______________________ (tlf./e-mail) |
| Hjemmesiden svarer ikke | Se status.vercel.com og status.supabase.com. Ellers udvikler |
| Database, login og filer | Supabase support (via dashboard, Pro-plan) |
| Backup-lager | Support hos backup-udbyderen |
| Mistanke om databrud | Udvikler **og** jeres GDPR-ansvarlige straks. Brud på persondatasikkerheden skal anmeldes til Datatilsynet inden 72 timer (se `docs/gdpr.md`) |

---

## 9. Omkostninger (ca.)

Supabase Pro ca. 25 USD/md. Vercel Pro ca. 20 USD/md. Backup-lager få kroner/md. GitHub gratis.
