# Fase 16: besøgstur på kortet

På **Kort** kan man nu samle op til 10 kunder til en besøgstur. Turen åbnes som én rute i Google Maps, og besøgene planlægges på én dag.

## Sådan bruges det
1. Gå til **Kort**. Filtrér gerne, fx på marked eller "Mine kunder".
2. Tryk på en kunde, og vælg **Tilføj til besøgstur**. Gentag for de andre kunder, højst 10.
   - Stoppene får numre på kortet og forbindes med en stiplet linje i den rækkefølge, de køres.
   - Tryk på kunden igen, og vælg **Fjern fra besøgstur** for at tage den af.
3. Under kortet står **Besøgstur** med stoppene i rækkefølge:
   - **Pilene** flytter et stop op eller ned. **✕** fjerner det.
   - **Korteste rækkefølge** sorterer stoppene, så turen bliver så kort som muligt. Telefonen spørger, om den må bruge din position, og turen starter så der, hvor du er. Uden din position bliver første stop liggende først.
   - Under listen står antal stop og cirka-længden **i luftlinje**. Den rigtige køretid ser du i Google Maps.
4. **Åbn ruten i Google Maps** åbner hele turen. På telefonen åbner den Google Maps-appen, og ruten starter, hvor du er.
5. **Planlæg besøg:** vælg en dato, og tryk **Planlæg N besøg**. Der oprettes et planlagt besøg hos hver kunde på turen med dig som ansvarlig, præcis som når man planlægger et besøg fra kundekortet.
   - Besøgene vises på forsiden "I dag" og i din kalender.
   - Har en kunde allerede et planlagt besøg den dag, oprettes der ikke et til.
6. **Ryd turen**, når du er færdig.

## Godt at vide
- **Turen gemmes i browseren** på den telefon eller computer, du bruger. Den overlever, at man skifter side eller lukker appen. Den deles ikke med kolleger og ligger ikke i databasen. Først når du planlægger besøgene, gemmes noget, nemlig de planlagte besøg.
- Et stop bliver på turen, selv om du ændrer filtrene. I listen står der så "ikke med i det filtrerede kort".
- **Højst 10 stop**, fordi Google Maps højst tager 9 stop undervejs plus slutmålet.
  - Åbnes linket i en mobilbrowser uden Google Maps-appen, viser Google kun de første 3 stop undervejs. Installér appen på telefonen.
- **Privatliv:** kun stoppenes adresser sendes til Google, og kun når du trykker på knappen (som ved "Rutevejledning" i fase 13). Din position bruges kun på telefonen til "Korteste rækkefølge" og sendes ingen steder hen.
- Brugere med kun læseadgang kan lave en tur og åbne ruten, men ikke planlægge besøg.

## Teknik
- `src/domain/geo/tour.ts`:
  - afstand i luftlinje
  - korteste rækkefølge: nærmeste nabo plus forbedring (2-opt). Resultatet bliver aldrig længere end rækkefølgen, man har.
  - Google Maps-linket
- `src/components/map/tour-store.ts`: turen i browseren (localStorage, nøglen `crm-besoegstur`).
- `src/components/map/TourPanel.tsx`: panelet under kortet.
- Server-handlingen `planTourVisits` i `src/app/[lang]/(app)/kort/actions.ts`:
  - tjekker rettigheder og data
  - springer kunder over, der allerede har et besøg den dag
  - Ingen ændringer i databasen var nødvendige.

## Sådan testes
- `tests/unit/tour.test.ts`: afstande, rækkefølge (også at den aldrig bliver længere) og linket.
- `tests/e2e/map.spec.ts`, "fase 16": to kunder på turen, flyt, rute, genindlæsning, planlæg (og planlæg igen), fjern og ryd. Testen kører på computer og telefon.

## Kendte mangler
- Rækkefølgen beregnes i luftlinje, ikke ad veje. Det er normalt tæt nok på i Danmark. Ved fjorde og broer kan Google Maps foreslå en anden rækkefølge.
- Turen kan ikke gemmes med et navn eller deles med en kollega.
- Kunder tilføjes kun fra kortet, ikke fra kundelisten eller kundekortet.
- Prikker, der ligger oven i hinanden, kan være svære at ramme. Zoom ind.
