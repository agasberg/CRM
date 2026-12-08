# Fase 9: status

Gemte visninger, masseredigering og en rapport over besøg til tiden. Systemet kører stadig kun lokalt.

## Gemte visninger (kundelisten)
- Knappen **Gem denne visning** gemmer den aktuelle søgning, filtrene og sorteringen under et navn.
- De gemte visninger står som knapper over listen. Ét klik åbner visningen igen. Den aktive visning er fremhævet.
- En visning er privat. Sæt flueben i **Del med alle brugere** for at give alle adgang til den. Delte visninger har et lille person-ikon.
- Kun den, der har lavet en visning, kan slette den (krydset ved navnet). En admin kan også slette delte visninger.
- Brugere med læseadgang kan også gemme deres egne visninger.

## Ret flere kunder på én gang
- Klik **Ret flere på én gang** over kundelisten. Så kommer der afkrydsningsfelter ved hver kunde og en boks øverst.
- Vælg kunderne, eller vælg **Alle … der matcher søgningen og filtrene**. Det gælder alle sider, højst 2.000 kunder ad gangen.
- Følgende kan ændres:
  - kundeansvarlig
  - kundeklasse
  - status
  - marked
- Felter, der står på *Uændret*, røres ikke.
- Systemet viser altid, hvad der ændres og for hvor mange kunder, før man bekræfter.
- Hver ændring kommer i ændringsloggen som en almindelig ændring. Besøgsdatoer beregnes igen med det samme, fx når klassen ændres.
- Kun brugere, der må redigere (admin og sælger), ser knappen.

## Rapport: Besøg til tiden
- Nyt menupunkt **Rapporter** (på computer og tablet).
- Rapporten viser, hvor stor en andel af de aktive kunder med faste besøg der er besøgt til tiden. Til tiden betyder status *I orden* eller *Snart*.
- Procenterne vises:
  - for alle kunder samlet og pr. klasse A/B/C
  - pr. kundeansvarlig, fordelt på klasse
  - med antal fysiske besøg pr. sælger de sidste 90 dage og 12 måneder
- Farver: grøn ved mindst 90 %, orange ved 70–89 %, rød under 70 %.
- Antallet af forfaldne er et link til kundelisten med de rigtige filtre (ansvarlig, klasse, forfaldne).
- Kunder med *Ingen faste besøg* vises for sig og tæller ikke med i procenten.

## Sådan tester du
1. **Gemt visning:**
   - Filtrér Kunder på Klasse A, og klik *Gem denne visning*.
   - Giv den et navn, og gem.
   - Klik *Nulstil filtre* og derefter på den gemte visning.
2. **Masseredigering:**
   - Søg efter et par kunder, og klik *Ret flere på én gang*.
   - Sæt flueben, vælg en ny kundeansvarlig, og klik *Opdatér …*. Bekræft.
   - Se ændringen i listen og i Ændringsloggen.
3. **Rapport:** Åbn *Rapporter*, og klik på et rødt "forfaldne"-tal.

Automatiske tests: `npm test` (187 unit- og databasetests) og `npx playwright test` (38 browsertests på computer og mobil).

## Kendte begrænsninger
- **Ingen fortryd-knap:** masseredigering kan ikke fortrydes med ét klik. De gamle værdier står i ændringsloggen.
- **Rapporten er et øjebliksbillede** af status lige nu. Den viser ikke, om besøg historisk blev gennemført til tiden.
- **Gemte visninger** gælder kun kundelisten, ikke pipelinen.
