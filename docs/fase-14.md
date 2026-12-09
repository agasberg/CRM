# Fase 14: konkurrenter på kunden

På kundekortet kan man nu notere, hvilke konkurrenter der leverer til kunden. Man vælger fra en fast liste, som en admin vedligeholder. Så bliver det samme firma altid stavet ens, og man kan filtrere på det.

## Sådan virker det
- **På kunden** (Rediger → kortet "Konkurrenter og leverandører") vælger man ét svar på "Hvem leverer ellers til kunden?":

  | Svar | Betyder |
  |---|---|
  | Ikke udfyldt | Ingen har taget stilling endnu (standard for alle eksisterende kunder) |
  | Ved ikke / ikke kendt | Vi har spurgt eller tænkt over det, men ved det ikke |
  | Ingen – vi er eneleverandør | Kunden køber kun hos os |
  | Kender leverandørerne | Sæt flueben ved en eller flere konkurrenter og/eller **Egen produktion** |

  - Sætter man et flueben, vælges "Kender leverandørerne" af sig selv. Vælger man et af de andre svar, fjernes fluebenene.
  - **Hovedleverandør** er valgfri: vælg den af de afkrydsede, der leverer mest.
  - **Bemærkning om leverandører** er det gamle fritekstfelt "Nuværende leverandører". Det, der stod der, er bevaret. Brug det til fx andele eller hvad de leverer.
- **Kundekortet** viser konkurrenterne under fanen Stamdata, med hovedleverandøren først: "Konkurrent 2 (hovedleverandør), Konkurrent 1, Egen produktion". Mødeforberedelsen viser dem også.
- **Filtret Konkurrent** på kundelisten og kortet: vælg en bestemt konkurrent eller "Konkurrenter ikke udfyldt", "Konkurrent: ved ikke", "Vi er eneleverandør" eller "Egen produktion".
  - "Konkurrenter ikke udfyldt" er nyttig til at finde de kunder, der mangler.
  - Filtret kan gemmes i en visning som de andre filtre.
- **Excel-eksport** har kolonnerne "Konkurrenter" og "Bemærkning om leverandører".
- **Ændringsloggen og historik-eksporten** viser ændringer i konkurrenterne med navn.

## Listen over konkurrenter (kun admin)
Under **Indstillinger → Konkurrenter**:
- **Ret navnet** og tryk "Gem navn". Navnet ændres på alle kunder, der har konkurrenten.
- **Tilføj** en ny konkurrent nederst. To konkurrenter kan ikke hedde det samme (store/små bogstaver tæller ikke).
- **Deaktivér** en konkurrent, man ikke bruger mere: den kan ikke længere vælges, men står stadig på de kunder, der har den (markeret "inaktiv").
- **Slet** kan kun bruges på en konkurrent, som ingen kunder har. Tallet "x kunder" er et link til kundelisten filtreret på konkurrenten.

## Før systemet tages i brug: ret Konkurrent 1–5
Systemet starter med fem pladsholdere: **Konkurrent 1, Konkurrent 2 … Konkurrent 5**.
1. Log ind som admin og gå til **Indstillinger → Konkurrenter**.
2. Skriv det rigtige navn i feltet og tryk **Gem navn** for hver af dem.
3. Tilføj flere med **Ny konkurrent**, og slet dem, I ikke skal bruge.

Det kan gøres når som helst, også efter at sælgerne er gået i gang, fordi kunderne peger på konkurrenten og ikke på navnet.

## Teknik (til den, der vedligeholder)
- Tabellen `competitors` og kolonnerne `competitor_status`, `competitor_ids`, `main_competitor_id` og `own_production` på `organizations`. Migration: `supabase/migrations/20261214000001_competitors.sql`.
- Databasen sikrer, at svarene hænger sammen: "Kender leverandørerne" kræver mindst én leverandør, hovedleverandøren skal være blandt de valgte, ukendte konkurrenter afvises, og en brugt konkurrent kan ikke slettes.
- Kun admins kan ændre listen (RLS). Alle med adgang kan læse den.
- **Rettelse i scriptene `npm run user:create` og `npm run db:seed-dev`:** nyere udgaver af Supabase Auth sender ikke rollen med, når et login gemmes første gang. Derfor blev logins fra scriptene afvist med "Oprettelse af en bruger kræver en invitation". Scriptene laver nu selv en invitation og bruger den med det samme (`scripts/lib/create-login.mts`). Invitationen står bagefter som "accepteret" under Brugere.

## Sådan testes
```bash
npm run db:reset
```
```bash
npm run db:seed-dev
```
```bash
npm test
```
```bash
npm run build && npm run test:e2e
```
- `tests/unit/competitors.test.ts`: svarene, teksten på kortet og filtret.
- `tests/db/competitors.test.ts`: reglerne i databasen, rettigheder, optælling og ændringslog.
- `tests/e2e/competitors.spec.ts`: hele vejen fra Indstillinger til kundekort og filter, på computer og telefon.

## Kendte mangler
- **Import fra Excel** fylder kun "Bemærkning om leverandører". Konkurrenterne læses ikke ud af en kolonne og skal sættes på kunderne bagefter. "Ret flere" kan heller ikke sætte konkurrenter på mange kunder ad gangen endnu.
- Man kan ikke lægge to konkurrenter sammen. Hvis den samme er oprettet to gange, skal kunderne flyttes manuelt, før den ene slettes.
- Der er ingen statistik endnu, fx "hvor mange kunder har Konkurrent 2 som hovedleverandør". Filtret plus antallet i listen dækker det indtil videre.
