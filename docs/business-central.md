# Business Central: opsætning

CRM'et henter hver nat **vores salg til kunden** fra Business Central:

- salg de sidste 12, 24 og 36 måneder (fakturaer minus kreditnotaer, ekskl. moms)
- købte m³ de sidste 12 måneder (varelinjer med enheden m³)

Det er kun læsning. CRM'et ændrer intet i Business Central.

## Sådan kobles kunderne

1. En kunde i CRM med **BC-kundenummer** får tallene fra den kunde i Business Central.
2. En kunde uden BC-kundenummer kobles, hvis dens *Internt kundenummer* er det samme som kundenummeret i Business Central, og kun én kunde i CRM har det nummer. Koblingen huskes: BC-kundenummeret bliver skrevet på kunden.
3. Kunder i Business Central, der har købt noget og ikke kan kobles, vises under **Indstillinger → Business Central**. Skriv deres BC-kundenummer på den rigtige kunde i CRM.

Tallene overskriver det, der er indtastet eller importeret, og kundekortet viser "fra Business Central".

Valuta: tallene står i kundens valuta i Business Central. En faktura i en anden valuta end kundens tælles ikke med og vises som advarsel. Beløb omregnes aldrig.

## Det skal IT / Business Central-partneren gøre (én gang)

1. **App-registrering i Microsoft Entra ID** (portal.azure.com → App registrations → New registration)
   - Navn fx "VTI CRM – læseadgang". Single tenant. Ingen redirect URI.
   - *API permissions* → Add → *Dynamics 365 Business Central* → **Application permissions** → `API.ReadWrite.All` (Business Central har ingen ren læse-tilladelse; den reelle adgang styres i trin 2). Klik *Grant admin consent*.
   - *Certificates & secrets* → New client secret. Kopiér værdien med det samme (den vises kun én gang). Notér udløbsdatoen, og sæt en påmindelse til at forny den.
2. **I Business Central**: søg efter siden *Microsoft Entra-programmer* (Microsoft Entra Applications) → Ny.
   - Klient-id: app-registreringens *Application (client) ID*.
   - Tilstand: Aktiveret.
   - Tilladelsessæt: kun læseadgang, fx `D365 READ` for det rigtige firma.
3. **Find enhedskoden for m³** på varelinjerne (fx `M3` eller `KBM`). Flere koder adskilles med komma.

## Indstillinger

| Navn | Hvad | Hvor |
| --- | --- | --- |
| `BC_TENANT_ID` | Directory (tenant) ID fra app-registreringen | GitHub secret |
| `BC_CLIENT_ID` | Application (client) ID | GitHub secret |
| `BC_CLIENT_SECRET` | Client secret | GitHub secret |
| `BC_ENVIRONMENT` | Miljøets navn, normalt `Production` | GitHub variable |
| `BC_COMPANY_NAME` eller `BC_COMPANY_ID` | Firmaet i Business Central | GitHub variable |
| `BC_LOCAL_CURRENCY` | Regnskabsvaluta, standard `DKK` | GitHub variable |
| `BC_M3_UNITS` | Enhedskoder for m³, standard `M3` | GitHub variable |
| `BC_SYNC_ENABLED` | `true` tænder den natlige kørsel | GitHub variable |

Jobbet bruger også `SUPABASE_URL` og `SUPABASE_SECRET_KEY`, som backup allerede bruger.

GitHub → Settings → Secrets and variables → Actions. Lokalt skrives de i `.env.local` (se `.env.example`).

## Test

```bash
npm run bc:sync -- --file tests/fixtures/bc-sample.json --dry-run   # uden Business Central, ændrer intet
npm run bc:sync -- --dry-run                                        # henter fra Business Central, ændrer intet
npm run bc:sync                                                     # rigtig kørsel
```

Hver kørsel (også prøvekørsler) står i loggen under **Indstillinger → Business Central**. Den natlige kørsel kan også startes med *Run workflow* på "Natlig backup og oprydning" i GitHub. GitHub sender en e-mail, hvis kørslen fejler.

## Fejl

- **"Login til Business Central fejlede (401)"**: forkert client id, secret eller tenant, eller secret er udløbet.
- **"Business Central svarede 403"**: appen mangler i *Microsoft Entra-programmer*, er ikke aktiveret eller mangler tilladelsessæt.
- **"Firmaet … findes ikke"**: ret `BC_COMPANY_NAME`; fejlbeskeden viser de firmaer, der findes.
