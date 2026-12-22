# Herkenning Metingen

Deze map bevat scripts om de eigen bladmuziekherkenning (`app/src/herkenning`) automatisch te meten en te controleren. 

Let op: de bladmuziek zelf (PDF-bestanden, PGM-grijsschaalbeelden en MusicXML/MXL-bronbestanden) staat niet in het openbare repository.

## Voorbereiding: PDF en Referentie omzetten

### 1. `teken.py`
Tekent de bladzijden van een PDF-bestand als grijsbeeld (PGM en PNG, 200 dpi).
* **Gebruik:** `python -I automatisering/herkenning-meting/teken.py <pdf> <uit-voorvoegsel> [aantal bladzijden]`
* **Uitvoer:** Maakt `<uit-voorvoegsel>1.pgm`, `<uit-voorvoegsel>1.png`, enzovoort.

### 2. `referentie.py`
Haalt de noten en eigenschappen per maat uit een MusicXML-bestand (`.mxl`) als JSON-referentiebestand.
* **Gebruik:** `python -I automatisering/herkenning-meting/referentie.py <stuk.mxl> <uit.json>`
* **Uitvoer:** Een JSON-bestand met de verwachte noten en maatgegevens per maat als referentie voor metingen.

---

## Meetscripts

### 3. `pijplijn.mjs`
Interne hulpmodule (bibliotheek) die PGM-bestanden inleest en de herkenningspipeline (`herken`) en modelopbouw (`bouwModel`) aanbiedt voor de andere scripts. Dit script wordt niet direct als meetscript uitgevoerd.

### 4. `balkkoppen.mjs`
Toont per balk wat de eigen herkenning aan het begin leest (sleutel, voortekening, maatsoort) en hoeveel voortekens bij noten worden gevonden.
* **Gebruik:** `node automatisering/herkenning-meting/balkkoppen.mjs <map>/galop-p1.pgm ...`
* **Uitvoer:** Overzicht per balk van lijnafstand, aantal balken, verwerkingsduur, sleutel, voortekening, maatsoort en het aantal gevonden voortekens bij noten.

### 5. `maatduur.mjs`
Berekent het aantal maten waarvan de duur niet klopt met de maatsoort na de volledige herstelketen.
* **Gebruik:** `node automatisering/herkenning-meting/maatduur.mjs <map>/galop-p1.pgm "<map>/sand-p1.pgm+<map>/sand-p2.pgm" [--toon]`
* **Uitvoer:** Per stuk het aantal maten en het aantal foute maatduren. Met `--toon` worden ook de foute maten en hun inhoud getoond.

### 6. `testset.mjs`
Meet de hele testset in een keer en vergelijkt met een vorige meting. Alle `<naam>-pN.pgm` in de map vormen per naam een stuk; de stukken lopen tegelijk in eigen processen, op hoogstens de helft van de kernen. Een liggende scan wordt eerst rechtop gezet, zoals in `keten.mjs`.
* **Gebruik:** `node automatisering/herkenning-meting/testset.mjs <map> [--vorige <json>] [--uit <json>]` (zet de uitvoer buiten het repo)
* **Uitvoer:** Een tabel met per stuk en in totaal de maten, foute maatduren (zoals `maatduur.mjs`), lege maten en noten, met tussen haakjes het verschil met `--vorige`. Let bij minder foute maten ook op de noten en lege maten: fouten kunnen ook verdwijnen doordat er noten wegvallen. `--uit` bewaart de meting als JSON. `HERK` werkt hier ook.
* **Verschil met de app:** de app vult lege maten met een hele rust voordat hij de maatduur controleert, en meldt daarom minder foute maten.

### 7. `devils-galop.mjs`
Meet de herkenning op Devils Galop (2nd Cornet): nootkoppen (plek), voortekens bij noten (soort en haakjes) en balkkoppen ten opzichte van de referentie.
* **Gebruik:** `node automatisering/herkenning-meting/devils-galop.mjs <map>` (met `p1.pgm`, `p2.pgm` en `ref.json` in de map).
* **Uitvoer:** Resultaten en tellers voor balkkoppen, nootkoppen en voortekens ten opzichte van de referentie.

### 8. `opbouw-devils-galop.mjs`
Meet de opbouw tot het muziekmodel op Devils Galop: vergelijkt per maat de noten en rusten van het model naast de referentie, vóór en na de herstelketen, inclusief maatduurmeldingen.
* **Gebruik:** `node automatisering/herkenning-meting/opbouw-devils-galop.mjs <map> [--toon]`
* **Uitvoer:** Vergelijking per maat van model en referentie; met `--toon` worden de verschillen per maat gedetailleerd weergegeven.

### 9. `maatsoorten.mjs`
Toont per stuk waar de maatsoort in het model verandert, en per deel hoeveel maten een maatduur-melding hebben na de herstelketen.
* **Gebruik:** `node automatisering/herkenning-meting/maatsoorten.mjs "<map>/goth-p1.pgm+<map>/goth-p2.pgm"`
* **Uitvoer:** Per stuk het aantal maten, en per deel de maatsoort, de eerste maat, het blad en het aantal foute maten.

### 10. `browserbladen.mjs` en `jpeg-grijs.py`
Haalt de bladzijden uit een pdf zoals de herkenning in de browser ze ziet (op de eigen resolutie van de scan) en schrijft ze als PGM; meet daarna met de andere scripts op die bladen.
* **Gebruik:** `node automatisering/herkenning-meting/browserbladen.mjs <pdf> <uit-voorvoegsel>` (zet de uitvoer buiten het repo)
* **Uitvoer:** `<uit-voorvoegsel>1.pgm`, `<uit-voorvoegsel>2.pgm`, ... met de maat in pixels.

### 11. `ankers.mjs`
Toont per balk het gedrukte maatnummer, de repetitiecijfers in een vierkant of rondje en de hokjes voor een eerste en tweede eind.
* **Gebruik:** `node automatisering/herkenning-meting/ankers.mjs <map>/galop-p1.pgm ...`


### 12. `antwoordbladen.mjs`, `antwoordmuziek.mjs` en `antwoordbladen-render.py`
Meet noot voor noot tegen een exact antwoord. Maakt vier eigen stukken met een vast zaad (samen vier voortekeningen en vier maatsoorten), zet die met Verovio in elk meegeleverd muzieklettertype en rendert ze op 150, 200 en 300 dpi, schoon en als nagemaakte scan (ruis, kleine draaiing, vaagheid). De herkenning is de keten uit `pijplijn.mjs`.
* **Gebruik:** `node automatisering/herkenning-meting/antwoordbladen.mjs [--uit <json>] [--vorige <json>] [--map <map>] [--muziek <musicxml>] [--lettertype <namen>] [--dpi <waarden>]` (namen en waarden met komma's). Vraagt python met PyMuPDF en Pillow (`PYTHON` voor een andere python); `npm ci` in `app/` moet gedaan zijn. `HERK` werkt hier ook.
* **Uitvoer:** Een rij per lettertype, resolutie en variant: goede noten (toonhoogte, voorteken en duur kloppen), fouten in toonhoogte, voorteken en duur, gemiste en extra noten, goed gelezen voortekens bij noten, rusten, gelezen maten en maten met een foute maatsoort of voortekening, met daaronder de vaakste fouten. `--vorige` toont het verschil, `--uit` bewaart de meting. De bladen komen buiten het repo (standaard in de tijdelijke map).
* **Grens:** alleen vioolsleutel en één stem, zonder bindbogen, triolen, akkoorden of meermaatsrusten. Het zegt niets over echte scans; daarvoor zijn `testset.mjs` en `devils-galop.mjs`.
