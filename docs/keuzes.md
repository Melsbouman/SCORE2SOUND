# Keuzes

## Online web-app
De app is een online web-app, waarbij we eerst lokaal bouwen en testen voordat we online gaan (hosting, accounts, opslag per gebruiker). Dit maakt het eenvoudiger om te verwerken en te testen zonder externe afhankelijkheden.

## Herkenning met Audiveris
De herkenning van bladmuziek gebeurt met Audiveris (gratis, open source, levert MusicXML) op de server. Dit biedt een krachtige en betrouwbare manier om noten uit PDF's, scans of foto's te extraheren.

## Vaste kleine set bibliotheken
We gebruiken alleen een paar vaste bibliotheken (verovio, fast-xml-parser, spessasynth_lib) en bouwen verder alles zelf met tests. Nieuwe bibliotheken zijn alleen met akkoord van Mels toegestaan. Dit minimaliseert de afhankelijkheid en houdt het project beheersbaar.

## Volgorde: eerst fundament met MusicXML
We beginnen met het fundament: MusicXML als invoer (inlezen, bekijken, afspelen, controleren, bewaren, exporteren). Daarna is herkenning alleen een nieuwe manier om aan MusicXML te komen. Zo werkt er snel iets, en is alles wat na de herkenning komt al getest. Dit zorgt voor een snelle basis en eenvoudige tests.

## Techniek: Node 24 met modules, zonder framework
De app draait op Node 24 met JavaScript-modules, zonder framework en zonder bouwstap. De server gebruikt de ingebouwde http-module. Tests gebeuren met node --test (npm test in app/). Dit houdt de configuratie eenvoudig.

## Bibliotheken: notatie, lezen, geluid
De vaste bibliotheken zijn: verovio 6.3 (LGPL-3.0) voor notatie als SVG, fast-xml-parser 5.11 (MIT) voor MusicXML, spessasynth_lib 4.4 (Apache-2.0) voor MIDI, en een vrije General MIDI-klankbank met verspreidingslicentie. Claude kiest welke. Dit biedt krachtige functionaliteit met open-source licenties.

## Eigen muziekmodel
Alles werkt op één JSON-model (docs/model.md) met per element een zekerheid (0 tot 1) voor wat de herkenning gaf. MusicXML is alleen invoer en uitvoer, niet het werkmodel. Zo zijn controleren, transponeren en samenvoegen gewone functies die je kunt testen. Dit centraliseert de data en maakt complexe operaties mogelijk.

## Eigen MIDI-schrijver
In plaats van Verovio's MIDI-schrijver maken we een eigen: klein, goed te testen, en hij kent ons model (volume per partij, tempo, herhalingen). Dit geeft meer controle over MIDI-output.

## Taal: Nederlands met Nederlandse muziektermen
De app is in het Nederlands, met muziektermen zoals een Nederlandse muzikant ze kent (maat, maatsoort, voortekens, partij, stemming). De instrumentenlijst begint bij fanfare en brassband (zoals althoorn en bugel) plus de gangbare orkestinstrumenten. Dit maakt de app toegankelijk voor de gebruiker.

## Mappenstructuur
De app heeft een duidelijke indeling: app/ (src/, public/, test/), docs/model.md. Dit zorgt voor een goed georganiseerde codebase.

## Twee rondes herkenning
Audiveris draait in twee rondes: eerst transcriptie, dan export naar MusicXML. Pagina's die niet lukken worden gemeld. Dit verbetert de herkenningsbetrouwbaarheid.

## Zekerheid uit de .omr
De app pakt de .omr uit en koppelt elke notenkop aan een noot, per maat, notenbalk en lijnpositie. `zekerheid` wordt de `ctx-grade` van de kop. Wat niet te koppelen is, krijgt 0,5. Rusten krijgen de `ctx-grade` van hun rust als die te vinden is, anders 1. Dit laat onzekere noten zichtbaar voor correctie.

## Origineel komt ook uit de .omr
Per pagina staat in de .omr de BINARY.png, de zwart-witafbeelding die Audiveris gelezen heeft. Zo is er geen PDF-bibliotheek nodig. Dit vereenvoudigt het verwerken van het origineel.

## Zip zelf lezen
We lezen zip-bestanden met ingebouwd node:zlib, geen nieuwe bibliotheek. Daarmee kan de app meteen ook .mxl openen. Dit verkleint afhankelijkheden.

## Herkennen is een klus op de achtergrond
Upload geeft meteen een nummer terug, de browser vraagt elke seconde de stand op. Audiveris schrijft per pagina de stappen in zijn uitvoer; daaruit komt de voortgang. Er draait één herkenning tegelijk. Dit biedt snelle feedback.

## Pagina's kiezen
Bij een PDF kun je aangeven welke pagina's. Dit verhelpt het probleem van grote PDF's.

## Uploadgrens 100 MB
De uploadgrens is verhoogd van 25 naar 100 MB, want een echte scan is groot. Dit ondersteunt realistische bestanden.

## Bewaren herkenning apart
De herkenning staat in app/herkenning/<id>/ (niet in git). De partituur krijgt `bron` en de noten `plek`, zodat een bewaard project het origineel terugvindt. Opruimen komt in fase 5. Dit bewaart gebruikerswerk.

## Onzekere noten zichtbaar
De app schrijft voor de weergave een `id` op elke noot en rust en een `color` op onzekere noten; Verovio neemt beide over. Exports blijven zonder kleur. Dit visualiseert onzekere noten.

## Corrigeren van noten
Klik op een noot, krijg een paneel omhoog of omlaag, voorteken, duur, noot naar rust en andersom, "Klopt". Plus "Volgende onzekere noot". Na elke wijziging tekent de app opnieuw. Dit maakt correctie mogelijk.

## Testvoorbeelden met echte Audiveris-uitkomst
Claude maakt een klein eigen voorbeeld met een echte Audiveris-uitkomst uit app/test/voorbeelden/. Partituren van anderen komen niet in de repo. Tests hebben Audiveris niet nodig: ze werken met dat voorbeeld en een nepprogramma. Eén extra test draait alleen als Audiveris er is. Dit test de herkenning zonder externe afhankelijkheden.

## Fouten in gewone taal
Geen Audiveris gevonden, geen notenbalken gevonden, afbeelding te klein ("scan op 300 dpi"), afgebroken. Dit biedt duidelijke foutmeldingen.

## Tekstsoorten en plaatsing
Een module verdeelt tekst in tempo, expressie, spelwijze en structuur, met plaatsing (tempo en structuur boven, expressie meestal onder, spelwijze boven) en cursief voor expressie, bold voor tempo; afkortingen blijven letterlijk. Dit verbetert de visuele weergave.

## Metronoom met de echte nootwaarde
Het model bewaart eenheid, punt en getal ("♩. = 180" blijft zo staan; het afspelen rekent om). Dit behoudt ritme nauwkeurig.

## Indelingscontrole
Vergelijkt systemen en maten per regel van de gerenderde notatie met de bron en geeft een kort verslag; naast de nauwkeurigheid van de noten een tweede score voor de opmaak. Dit controleert de opmaak.

## Mooiere opmaak
Een titelblok zoals de uitgevers het doen (titel gecentreerd, instrument links, componist rechts), een rustiger notenlettertype, ruimere afstanden, de pagina als papier met marges. Dit verbetert de weergave.

## Agentworkflow: twee Claudes
Sinds 22 december 2026: Claude 1 plant, bouwt mee en controleert; Claude 2 (tweede account) bouwt taken; Codex maakt alleen ontwerpen. Copilot, Gemini en Hermes doen niet meer mee. Minder overdracht en minder vastgelopen taken. Een script controleert.

## Accounts met uitnodigingscode
Er zijn accounts, maar ze worden aangeboden via een uitnodigingscode. Dit controleert de toegang.

## PDF met watermerk
De server maakt de PDF met pdfkit en svg-to-pdfkit (akkoord van Mels op 3 november 2026). Elke pagina krijgt het watermerk SCORE2SOUND. Lukt dat niet, dan opent de browser het afdrukvenster.

## Lint en vaste speler
Het lint met tabbladen staat boven de partituur. De speler staat buiten het lint, vast onderaan, zodat hij blijft zichtbaar als je van tabblad wisselt (gevonden en opgelost op 3 november 2026).

## Lettertypen en kleuren (merk-PDF van Mels)
Logo: Archivo Black, met de 2 in het groen. Hoofdteksten: Bodoni (Bodoni Moda met optische grootte 6, zodat de haarlijnen stevig blijven). Overige tekst: Poppins. Kleuren: #1C4A14, #2B6A1F, #F0EDE1, #0D150B, #FFFFFF en #C7E3B0.

## Instrumentnamen voor de regel
In een partituur met meer dan een partij staan de instrumentnamen voor elke regel. In een losse partij hoeft dat niet; daar staat de naam met de stemming linksboven (Mels, 3 november 2026).

## De pdf van de server (stand 3 november 2026)
De pdf bevat notenbalken, noten, stokken en balken, een schuin watermerk, paginanummers en bovenaan het titelblok (titel, partijnaam met stemming, componist en arr.). Bij een losse partij staat de partijnaam niet voor de balk. De standaardlettertypen kennen het teken voor mol niet; daarom staat daar een b.

## Wat de herkenning achteraf herstelt
Audiveris leest soms de verkeerde maatsoort (9/8 of 5/4 als 6/8 of 4/4) en slaat maten rust aan het begin over. We herstellen de maatsoort uit de inhoud van de maat (herstelMaatsoorten) en zetten de maten rust voor het eerste repetitiecijfer terug (vulBeginRust). Dat gebeurt alleen bij herkende bladmuziek, niet bij een MusicXML-bestand dat je zelf opent.

## De herstelketen van de herkenning
Na het lezen van de uitvoer van Audiveris volgen vier stappen in vaste volgorde: de maatsoort uit de inhoud van de maat afleiden, de maten rust aan het begin terugzetten uit het eerste repetitiecijfer, ontbrekende maten tussen repetitiecijfers vullen (een lege maat wordt een samengestelde rust, anders komen er onzekere rustmaten bij) en verdachte noten die ver van hun buren liggen rood maken. Alles wat onzeker is, staat rood.

## Zangtekst-ruis uit de herkenning
Audiveris leest soms paginatekst (de regel van de uitgever), tuplethaakjes of dynamiektekens als zangtekst. Heeft een partij zangtekst bij minder dan 40 procent van de noten, dan is het geen zangpartij en wordt alle zangtekst weggehaald.

## Partijnaam en titel uit de herkenning
Audiveris noemt een partij Voice. De herkenning zoekt in de kopregels van de pagina een regel met een instrument en gebruikt die als partijnaam, zonder het toonsoort-voorvoegsel (Bb Solo Cornet 3, 4 wordt Solo Cornet 3, 4; de stemming staat apart). Een titel in hoofdletters met een losse medeklinker midden erin (SAN D AND STARS) wordt samengevoegd tot SAND AND STARS.

## Tempo uit de tekst
Audiveris leest een tempoaanduiding als Vivace risoluto (J. = 148) als gewone tekst, waarbij het notenteken als J wordt gelezen. De herkenning haalt het getal eruit, rekent een punt-kwart om naar kwarten per minuut (148 wordt 222) en zet het als tempo in het stuk. Het afspelen volgt dan het tempo van het stuk, en het percentage in de speler past dat aan.

## Een pagina die te zwaar is
Audiveris geeft een pagina soms op na een tijdslimiet (bij Extreme Make-over blad 3 en 6). De herkenning slaat zo'n pagina dan over met de melding Pagina N is overgeslagen en kan hervatten bij de stap waar de pagina vastliep. De rest van het stuk blijft bruikbaar.
