# Fase 1: status

## Hvad er lavet

- **Opsætning:** Next.js 16, TypeScript, Supabase-skema som SQL-migreringer, CI på GitHub, sikkerhedsheadere.
- **Hele datamodellen** fra fase 0 er oprettet i databasen med regler, adgangskontrol, soft delete og ændringslog. Senere faser bygger skærmbilleder ovenpå uden at ændre fundamentet.
- **Login** med e-mail og adgangskode. **Valgfri 2FA** med en godkendelses-app (Min konto). Ingen selvregistrering: brugere oprettes med `npm run user:create`.
- **Roller** (Admin, Sælger, Læseadgang) håndhæves i databasen. Der er ingen brugeradministration i UI'et.
- **Kundeoversigt:** søgning (navn, CVR, by, kundenummer, kontaktperson), filtre (ansvarlig, klasse, status, marked, besøgsstatus), sortering ved klik på kolonner og sideskift. Tryk `/` for at søge. På mobil vises kort i stedet for en tabel.
- **Kundekort:** opret, se, ret og slet (papirkurv). "Vigtig info og aftaler" kan rettes direkte på kortet. Næste besøg og besøgsstatus beregnes allerede ud fra databasen.
- **Designsystem** og **/styleguide** (kun admin) med farver, typografi og alle komponenter.
- **PWA:** kan installeres på telefonen og viser en side uden forbindelse. Pladsholder-ikon og -navn "CRM".

## Sådan tester du

1. Log ind. *Forkert adgangskode skal give en dansk fejlbesked.*
2. **Kunder → Ny kunde:** tryk *Opret kunde* uden at udfylde noget. Der skal komme fejl ved Kundenavn. Udfyld navn, prøv et CVR med "DK" foran og et potentiale som "1.250.000", og gem.
3. Ret "Vigtig info og aftaler" direkte på kortet.
4. Brug søgefeltet og filtrene. Vælg *Besøgsstatus → Forfaldne*. Klik på kolonneoverskrifter for at sortere.
5. Slet en kunde. Den forsvinder fra listen.
6. **Min konto:** slå 2FA til med fx Microsoft Authenticator, log ud og ind igen, og skift adgangskode.
7. **Stilguide:** godkend farver, typografi og komponenter.
8. På telefonen: åbn siden, og vælg *Føj til hjemmeskærm*.

Automatiske tests: `npm test` (78 tests) og `npm run test:e2e` (8 klik-tests på desktop og mobil).

## Kendte mangler og bemærkninger

- Tidslinje, kontaktpersoner, dokumenter, salgssager og planlægning af besøg vises som "Kommer i fase X".
- Der er ingen visning af papirkurven endnu (gendannelse kan ske i databasen). Den kommer sammen med GDPR-funktionerne i fase 6.
- Datofelter vises i browserens eget format. En dansk browser viser dd.mm.åååå.
- Nulstilling af adgangskode via e-mail kræver jeres SMTP-opsætning i Supabase. Indtil da nulstiller admin den.
- Natlig backup og drift-guide kommer i fase 6.
- Branche-listen (Vindue, Møbel, DIY, Trappe, Andre) kan udvides i databasen og i `src/i18n/da.ts`.
