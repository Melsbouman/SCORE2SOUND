# Werkvoorraad

Hieruit maakt Claude nieuwe taken als er minder dan 6 open zijn. De oude, uitgebreide lijst staat in de git-geschiedenis.
Focus sinds 8 nov: een werkende scanner met verbeteren in de editor (`plannen/2026-11-08-scanner.md`). Onderzoek: `onderzoek/2026-11-08-open-source.md`. Laatste nachtrapport: `nacht/rapport-2026-12-23.md`.

## Wacht op een besluit van Mels
- Audiveris `development`-tak bouwen (JDK 25 + Gradle) en met de scanmeting naast 5.11 leggen: heeft reparaties voor het cijfer boven meermaatsrusten, herhalingen en hokjes 1./2. (download, 's nachts tegengehouden door de beveiliging).
- copisteria (Apache-2.0, CPU) proberen als tweede motor op dezelfde testset (download).
- PDMX (CC BY 4.0) ophalen voor echte brass-partijen als referentie (`PDMX.csv` 225 MB, MusicXML 1,9 GB).

## Besloten door Mels (9 nov)
- Origineel naast de scan: niet terug (weinig toegevoegde waarde). Kwam op 23 dec per ongeluk terug (#2006); staat nu standaard dicht achter een knop (#2030). Weghalen of zo laten: aan Mels.
- Knop "Invoegen" bij de melding over een weggelaten meermaatsrust: gebouwd (#1819, PR #1820).
- Paletten met tekens en slepen naar een maat of noot: gebouwd (branch `claude/palet-met-tekens`).

## Fase 1 (scanmeting)
- Referentie van Mels: 2 pagina's African Symphony (MusicXML), daarna in `testset.json` met de paginanummers.
- Losse partijen maken uit PDMX-stukken: één partij, `<multiple-rest>` op reeksen lege maten, A4-pdf.
- Na elke golf `node automatisering/scanmeting.mjs` en de meetronde over `C:\Brassmuziek PDF` (stand na de nacht van 8 nov in het nachtrapport).
- musicdiff (`-o omrned`) als tweede mening op 3 paren.

## Herkenning na de nacht van 22 op 23 december (eigen herkenning in de browser)
Grootste winst eerst; meet elk punt op alle sets en bekijk uitsneden.
- Waardestrepen die op een notenlijn liggen worden half weggehaald, waardoor achtsten als kwarten lezen. Proef: lokale branch `claude/nacht-balklijn` (met test). Perihelion blad 9: 14 duren goed hersteld, geen kop veranderd. Over alle sets echter 28 foute maten meer (Scherzo +34, Makeover -4, Pentagram +4). Zoek uit wat er in Scherzo misgaat, bijvoorbeeld met een grens per blad.
- Balkkop: 12/8, 4/4 en 2/4 midden in de regel of aangekondigd aan het eind; alla breve, waarschuwingstekens en 7/8; kruisen gevolgd door herstellingstekens; mollen vast aan een notenlijn (Gothique); regels zonder sleutel (Ter Herdenking blad 1). #2022.
- Petaluma (antwoordbladen): voortekening 2 gelezen als 0 (166 keer), 6/8 als 3/4 (162 keer).
- Halve koppen: dunne handgeschreven halven (Sneeuwwals, Perihelion); een deel van de halven zonder stok is de buik van een mol en kan weg. #1984.
- Warmup blad 4: kwarten als halven, omdat het blad op klein formaat gelezen wordt (vergroot vindt 6 van de 7 balken).
- Rusten: hele rusten (Perihelion, 8), halve blokjes in de tweede stem, lage zestiende en achtste rusten, kleine rusten (Two Worlds).
- Duren: triool boven een gepunteerde groep; twee duren aan een stok; punt net te ver (`maakZoekPunt`, 0,35 in plaats van 0,3 lijnafstand is niet geprobeerd); punten Warmup blad 4.
- Valse koppen in tremolo's, procenttekens en maatsoortcijfers. Het filter voor korte waardestrepen haalt er ongeveer 17 weg, maar scheelt niets in de maten (branch lokaal, geen test).
- Maatstrepen: samengevoegde maten in Gothique, Sleigh en Scherzo; lege balken die als maten tellen (Walsjazz).
- Bladen: volgorde van een boekje (Young part II) en een merkteken "nieuw stuk" in het model; helften van liggende bladen rechtzetten; `verwijderLijnen` wordt twee keer per blad berekend.
- Kleine cue-noten worden half gelezen (Two Worlds). Lage voorrang.
- Digitale pdf's: niet-ingesloten lettertypen; patronen, verlopen en doorzichtige groepen.

## Herkenning (oude lijst, vooral Audiveris)
- Cijfer boven een rustbalk op een scan (Distant Land 98: 6, Sand and Stars regel 2: 4, 2, 3, Suite Gothique blad 2: 6): de Windows-tekstherkenning leest een los cijfer niet, ook niet op een vergrote uitsnede (getest). Kandidaten: Tesseract met `--psm 10` op een uitsnede, of de eigen sjablonen voor 0-9 uit `app/src/server/kaders.mjs` op de vormen boven de rustbalk; eerst meten hoe vaak een cijfer verkeerd gelezen wordt. Bij Distant Land 98 en Sand and Stars regel 2 helpt het pas als Audiveris de rustbalk als eigen maat ziet.
- Gedrukte maatnummers aan het begin van een regel: bij een digitale pdf goed gelezen (Devils 16 van 17), bij een scan met Windows-tekstherkenning wisselend (Renaissance wel, Distant Land 1 van 16, Sand and Stars met fouten). Tekstherkenning op een uitsnede links boven elke regel proberen.
- Renaissance: 13 maten ontbreken vóór regel 106 (geen eerder gedrukt nummer gelezen); de app meldt het.
- Alleen een latere pagina scannen (paginas): een repetitiecijfer in de eerste acht maten (bijvoorbeeld 41) geeft dan een beginrust van tientallen maten. Bij een scan die niet op pagina 1 begint geen beginrust maken.
- Maat één notenwaarde te lang omdat Audiveris een achtste als kwart las (Galop 52, 77): de noot met een gat erna zo klein als na een achtste wordt een achtste. Alleen voor eenvoudige maten; Sand and Stars (zestienden, 6/8, kwintolen) heeft er tientallen.
- Galop: maat 39 en hokje 1 (40) zijn bij Audiveris één stapel (twee keer zo breed, zonder maatstreep in het midden); vanaf letter E nummert de herkenning één te laag. Het blad heeft 105 maten.
- Devils Galop: maat 69 tot 73 (rusten van 3 en 3 maten) leest Audiveris als één rust van 3; de nummermelding wijst erop.
- Distant Land: 130 van de 134 maten; een maat te veel in regel 3 en 4 (Audiveris splitst een maat), de rust van 6 maten bij 98 wordt niet gelezen.
- Meldingen met een maatnummer in de tekst ("Maat 53: ...") houden dat nummer na het invoegen van maten; de maat waar ze bij horen schuift wel mee.
- Tempowisselingen midden in het stuk koppelen aan maten; Galop: arrangeur, en de laatste 4 maatduur-meldingen (31, 52, 77, 97).

## Editor
- Tabs Bestand (285 px) en Partijen (360 px) zijn hoger dan de andere vier (110 px).
- Akkoordsymbolen gaan niet mee bij transponeren.
- Eerder ingelezen stukken en bestanden boven 40 MB hebben geen origineel achter de knop.
- Afspelen en invoer op een echte telefoon zijn alleen nagebootst; bevindingen van de controle in #1949.
- `/api/account` geeft zonder accounts een 404 in de console.
- Pdf-export van een partituur zet elke partij op een eigen pagina (gezien bij de scanmeting).

## Fase 2
- Statische build (A4) en inloggen met Google (A5). Browser-import en opslag in de browser zijn klaar.

## Overig
- Taakcontrole in `automatisering/taak-check.sh` aanpassen voor verwijdertaken en nieuwe mappen.
- Donkere modus. Luistertest klankbanken (VSCO 2 CE en de huidige).

## Werkwijze
