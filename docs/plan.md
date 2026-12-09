# Plan for de resterende faser

Opdateres løbende, når der aftales ændringer. Senest ændret: december 2026.

| Fase | Indhold | Status |
|---|---|---|
| 0 | Krav, datamodel og arkitektur | Godkendt |
| 1 | Opsætning, login, roller, kundeoversigt, kundekort, designsystem, PWA | Leveret (design godkendes til sidst) |
| 2 | Excel/CSV-import, nye kundefelter og testdata | Leveret, se `docs/fase-2.md` |
| 3 | Kontaktpersoner, interaktioner, noter, dokumenter, .msg/.eml, **påmindelser** | Leveret, se `docs/fase-3.md` |
| 4 | Besøgslogik, **kunder uden faste besøg** og **forsiden "I dag"** (kalender, forslag til kontakt, påmindelser) | Leveret, se `docs/fase-4.md` |
| 5 | Pipeline med eget menupunkt + salgsmuligheder på forsiden | Leveret, se `docs/fase-5.md` |
| 6 | Sikkerhed, backup, GDPR, dokumentation, deployment | Leveret, se `docs/fase-6.md`. Mangler: idriftsættelse (README 4) og designgodkendelse |
| 7 | Salgstal, kalenderopgaver, m³ og logo | Leveret, se `docs/fase-7.md` |
| 8 | Business Central og koncerner | Leveret, se `docs/fase-8.md` |
| 9 | Gemte visninger, ret flere på én gang, rapport over besøg til tiden | Leveret, se `docs/fase-9.md` |
| 10 | Flere brugere: invitationer, roller, deaktivering, overdragelse, glemt adgangskode | Leveret, se `docs/fase-10.md` og `docs/brugere.md` |
| 11 | Excel-udtræk af historik (admin): interaktioner, salgssager, påmindelser, ændringslog | Leveret, se `docs/fase-11.md` |
| 12 | Dansk og engelsk: hver bruger vælger selv, datoer og tal følger sproget | Leveret, se `docs/fase-12.md`. Fagord på engelsk afventer gennemlæsning |
| 13 | Kunderne på et kort (OpenStreetMap): farve efter besøgsstatus, samme filtre som listen, rutevejledning | Leveret, se `docs/fase-13.md` |
| 14 | Konkurrenter på kunden: fast liste under Indstillinger, flere leverandører, hovedleverandør, egen produktion, filter og eksport | Leveret, se `docs/fase-14.md` |
| 15 | Konkurrenter i "Ret flere på én gang" og i importen fra Excel | Leveret, se `docs/fase-15.md` |
| 16 | Besøgstur på kortet: op til 10 kunder, korteste rækkefølge, rute i Google Maps, planlæg besøgene på én dag | Leveret, se `docs/fase-16.md` |
| 17 | Statistik over konkurrenter: udfyldningsgrad, kunder og hovedleverandør pr. konkurrent, pr. klasse, kundeansvarlig og marked | Leveret, se `docs/fase-17.md` |

## Aftalte ændringer

### Import og nye kundefelter (fase 2, aftalt december 2026)

Udgangspunkt: det eksisterende Excel-ark har ét faneblad pr. land/marked (fx "Benelux"), og alle faneblade har samme kolonner.

**Ændringer i datamodellen**
- **"CVR / reg.nr."** i stedet for kun CVR. Kravet om 8 cifre gælder kun danske kunder. Dubletkontrol sker på land + nummer.
- **Nye og ændrede felter på kundekortet:**
  - **Træsorter:** flere kan vælges. Listen indeholder Fyr og Gran og kan udvides senere.
  - **Kundens omsætning:** beløb + valuta (DKK/EUR/SEK/NOK/GBP).
  - **Årligt potentiale:** beholdes og ændres til beløb + valuta, ligesom omsætningen.
  - **Potentiale i m³:** nyt felt. Potentiale i penge og i m³ er to selvstændige tal.
  - **Vores salg til kunden, rullende 12, 24 og 36 måneder:** tre beløb + valuta + "opdateret pr."-dato. Se åbent spørgsmål om datakilde.
- **Landelisten** udvides med Belgien og Luxembourg.

**Importen**
- Man kan vælge flere faneblade i én import. Marked sættes pr. faneblad, og fanebladets navn foreslås.
- Kolonnerne kobles automatisk ud fra arkets overskrifter. Ekstra mellemrum og store/små bogstaver ignoreres. Koblingen kan rettes, før der importeres.

| Arkets kolonne | Felt i CRM'et |
|---|---|
| Navn | Kundenavn |
| website | Website |
| Land | Land (landenavn → landekode) |
| Adresse | Gade, postnr., by (deles op; det, der ikke kan deles sikkert, lægges i gade) |
| Company registration number | CVR / reg.nr. |
| Telefonnummer | Hovedtelefon |
| email | Generel e-mail |
| Ansvarlig sælger | Kundeansvarlig (matches på navn; ukendte navne kommer i fejlrapporten) |
| Sector | Branche (oversættes til Vindue/Møbel/DIY/Trappe/Andre) |
| Hvilke træsorter bruger de? | Træsorter |
| Turnover | Omsætning |
| Potential annual consumtion in m3 | Potentiale i m³ |
| Rating A-B-C | Kundeklasse |
| Own Production / Suppliers | Konkurrenter (navne kobles til listen under Indstillinger, se `docs/fase-15.md`). Teksten gemmes også som bemærkning. |
| Frequency | Springes over som standard (besøgsfrekvensen styres af kundeklassen). Kan i stedet kobles til "Salg rullende 12 mdr.", hvis kolonnen bruges til det. |
| Last visit / contact | Seneste besøg/kontakt (se nedenfor) |
| Comments | Note på tidslinjen, mærket "Importeret" |

**Valg der træffes ved hver import**
- **Status** for hele filen (fx Potentiel for "New customers").
- **"Last visit / contact"** tæller enten som *Fysisk besøg*, der nulstiller besøgsuret, eller som *Anden kontakt*.

**Besluttet**
- Kontaktpersoner importeres ikke. De tastes ind løbende (fase 3).
- Status for hele filen vælges ved import.
- Adressen deles op i gade, postnr. og by.

**Rullende salg 12/24/36 mdr. (besluttet)**
- Tallene er *vores salg til kunden*.
- **v1:** felterne kan rettes på kundekortet og indlæses i importen. Hvert sæt tal gemmer kilde (manuel, import eller ERP) og "opdateret pr."-dato.
- **På sigt:** tallene hentes direkte fra ERP-systemet. Datamodellen er forberedt til det. Selve integrationen er uden for v1 og aftales, når ERP-systemet og dets muligheder for udtræk er kendt.

### Påmindelser (ny funktion, aftalt december 2026)

En påmindelse er en opgave til en selv på en kunde, fx "Ring til indkøbschefen" eller "Send tilbud på trapper". Påmindelser vises kun i systemet. Der sendes stadig ingen e-mails (e-mailpåmindelser er uden for scope).

- **Felter:** kunde (påkrævet), kontaktperson (valgfri), salgssag (valgfri, fra fase 5), type, forfaldsdato (påkrævet), klokkeslæt (valgfrit), note, ansvarlig, status (åben/udført).
- **Typer:** Ring · Send e-mail · Send tilbud · Andet.
- **Oprettes** fra kundekortet (højst 3 klik, også på mobil) og fra forsiden.
- **Når den markeres som udført**, kan man med ét klik logge en interaktion, fx "Telefon" for en udført "Ring". Det er valgfrit.
- En påmindelse påvirker **ikke** besøgsuret. Det gør kun et logget fysisk besøg.
- **Forfaldne** påmindelser (datoen er passeret, og de er ikke udført) markeres med rødt og ikon.
- **Datamodel:** ny tabel `tasks` med de samme fælles felter (oprettet/ændret af, soft delete, ændringslog) og samme adgangsregler som de øvrige tabeller. Den tilføjes som en ny migrering i fase 3.

### Forsiden "I dag" (fase 4, salgsdelen i fase 5)

Forsiden er startsiden efter login og det første punkt i menuen.

1. **Nøgletal øverst:** forfaldne besøg · aktive kunder, der aldrig er besøgt · åbne påmindelser i dag/forfaldne · åbne leads · samlet værdi af åbne salgsmuligheder · vundet, tabt og annulleret i år.
2. **Kalender:** månedsvisning med markering af dage, der har indhold. Klik på en dag viser dagens
   - planlagte besøg,
   - påmindelser,
   - loggede interaktioner.

   Synkronisering med Outlook-kalenderen er stadig uden for v1.
3. **Påmindelser:** forfaldne og dagens påmindelser med en knap til at markere dem udført, samt "Ny påmindelse".
4. **Forslag til kontakt:**
   - Viser aktive kunder, hvis besøg er forfaldent eller som aldrig er besøgt.
   - Sorteringen er "aldrig besøgt" først og derefter efter, hvor meget besøget er overskredet *i forhold til klassens interval*. En A-kunde 2 måneder over tid kommer før en C-kunde 1 uge over.
   - Alt gælder **på kundeniveau**: et fysisk besøg hos én kontaktperson nulstiller uret for hele kunden.
   - For hver kunde vises også datoen og typen for **seneste kontakt af enhver art**, så man kan se, om der fx netop har været en telefonsamtale.
   - Knappen "Planlæg besøg" opretter et planlagt besøg direkte fra listen.
   - Planlagte besøg i de næste 30 dage vises i kalenderen.
5. **Åbne salgsmuligheder (fase 5):** samlet værdi og en liste med kunde, titel, beløb og forventet lukkedato. Sager med overskredet lukkedato står øverst og er markeret. Der er et link til pipelinen.

### Kunder uden faste besøg (fase 4, aftalt december 2026)

Salgschefen kan beslutte, at en aktiv kunde ikke skal have faste besøg, fx fordi kunden kun handler via webshop, ligger for langt væk, eller fordi potentialet er for lille.

- **Felt på kundekortet:** "Besøgsfrekvens" med to valg:
  - *Følg kundeklassen* (standard).
  - *Ingen faste besøg*. Kræver en **årsag**, valgt fra en liste (Lavt potentiale · Handler kun online/telefonisk · Geografi · Kundens ønske · Andet) og eventuelt suppleret med fritekst.
- **Valgfri "Genovervej den"-dato.** På datoen dukker kunden op som påmindelse på forsiden, så beslutningen ikke bliver glemt.
- **Virkning:**
  - Kunden tæller ikke med som forfalden eller "aldrig besøgt".
  - Den kommer ikke på listen "Forslag til kontakt".
  - Status vises som "Ingen faste besøg" med et neutralt mærke og ikon.
  - Den kan stadig planlægges og besøges manuelt. Besøg logges som normalt.
- **Synlighed:**
  - Kundeoversigten får et filter "Ingen faste besøg", så listen kan gennemgås.
  - Ændringsloggen viser, hvem der har slået det til og hvornår.
- **Rettigheder:** Både Admin og Sælger kan slå "Ingen faste besøg" til og fra (besluttet december 2026). Læseadgang kan kun se det.
- **Datamodel:** nye felter på `organizations`: `visit_policy` (`follow_class` / `none`), `visit_exemption_reason`, `visit_exemption_note` og `visit_review_on`. Besøgsreglen i databasen udvides, og der skrives automatiske tests for undtagelsen.

*Fravalgt alternativ:* en ekstra kundeklasse "D – ingen besøg". Det er enkelt, men blander potentiale og besøgsbeslutning sammen. Desuden kan der ikke angives en årsag.

### Pipeline (fase 5)

Eget menupunkt "Pipeline" med tavle (Lead, Salgsmulighed, Afsluttet) og liste over alle salgssager på tværs af kunder, med filter på ejer, kunde og fase.
