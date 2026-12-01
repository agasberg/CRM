# Plan for de resterende faser

Opdateres løbende, når der aftales ændringer. Senest ændret: december 2026.

| Fase | Indhold | Status |
|---|---|---|
| 0 | Krav, datamodel og arkitektur | Godkendt |
| 1 | Opsætning, login, roller, kundeoversigt, kundekort, designsystem, PWA | Leveret, afventer designgodkendelse |
| 2 | Excel/CSV-import og testdata | Næste |
| 3 | Kontaktpersoner, interaktioner, noter, dokumenter, .msg/.eml, **påmindelser** | |
| 4 | Besøgslogik og **forsiden "I dag"** (kalender, forslag til kontakt, påmindelser) | |
| 5 | Pipeline med eget menupunkt + salgsmuligheder på forsiden | |
| 6 | Sikkerhed, backup, GDPR, dokumentation, deployment | |

## Aftalte ændringer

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

### Pipeline (fase 5)

Eget menupunkt "Pipeline" med tavle (Lead, Salgsmulighed, Afsluttet) og liste over alle salgssager på tværs af kunder, med filter på ejer, kunde og fase.
