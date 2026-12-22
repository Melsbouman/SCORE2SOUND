# Overdracht nacht 22 op 23 december 2026

Voor de nieuwe orkestrator-chat. Dit bestand en `SCORE2SOUND-nachtplan-2026-12-22.md` zijn samen genoeg om verder te werken. Waar ze verschillen, geldt dit bestand.

## 1. Opdracht van Mels
- "vannacht moeten de PDF scan naar notatie en editor helemaal goed prefect zijn zodat het morgenochted helemaal af is om 8 uur, dan schakel je jezelf uit."
- **Eindtijd 08:00.** Eindcontrole vanaf 07:15. Daarna stopt het werk: geen nieuwe beurten of agents. De pc blijft aan.
- Uitvoerders: de orkestrator en zijn eigen agents, plus Claude 2 zodra die weer kan inloggen. Codex alleen voor ontwerp. Geen andere modellen.
- Bladmuziek op de pc mag als testmateriaal gebruikt worden. Bijhouden in GitHub en in de vault `C:\Obsidian Vault\SCORE2SOUND`.
- Al aan Mels verteld: foutloos voor elke scan kunnen we niet beloven. Het doel is dat nette gedrukte partijen zo goed mogelijk gaan, dat twijfelgevallen zichtbaar zijn in de editor en dat handschrift een melding geeft.

## 2. Waar we staan
Meting op 13 echte stukken (3940 maten), foute maatduur:

| Moment | Foute maten |
|---|---|
| Begin van de avond | 1108 (28%) |
| Na lijnen weghalen en punten | 1070 |
| Na rusten en duren | 871 |
| Met maatduurherstel | 808 |
| Met koppen (PR 1942) | **728 (18%)** |

Let op: dit getal meet alleen of de duur van een maat klopt, niet of de noten kloppen. Een deel van de daling (het maatduurherstel) is een beredeneerde gok van de app; die maten blijven in de lijst "maten nakijken" staan. Toonhoogte en duur meten we met de antwoordbladen.

Per stuk fout: flugel 231, gothique 90, sand 86, bond 69, masque 68, meditation 53, jazz 39 (handschrift), renaissance 31, carol 30, foruntous 16, highland 10, distant 5, galop 0.

Antwoordbladen (120 getekende bladen, exact antwoord bekend), per muzieklettertype:

| Lettertype | Noten goed | Voorteken fout | Extra noten | Maatsoort fout | Rust gemist |
|---|---|---|---|---|---|
| Bravura | 98,3% | 19 | 8 | 0 | 2 |
| Leland | 98,1% | 23 | 10 | 0 | 3 |
| Gootville | 97,7% | 22 | 22 | 0 | 2 |
| Leipzig | 96,8% | 57 | 14 | 27 | 3 |
| Petaluma (lijkt op handschrift) | 83,4% | 447 | 312 | 545 | 160 |
| **Samen** (14730 noten) | **94,8%** | **568** | **366** | **572** | **170** |

Belangrijk: het totaal wordt bijna helemaal bepaald door Petaluma. Kijk dus per lettertype. Het gewone gedrukte schrift zit al op 97 tot 98%, en winst op Petaluma zegt weinig over de gewone partijen van Mels. De echte scans gaan voor. De zwakste gewone bladen zijn die op 150 dpi met scanruis (91 tot 94,5%).

Gemerged vannacht: PR 1918, 1919, 1923, 1927, 1928, 1933 tot en met 1941 en 1942. Klaar zijn dus: scans met JBIG2 en stroken, liggende bladen rechtop, maatsoort C en alla breve, melding bij handschrift, balk "maten nakijken" in de editor, maatduurherstel, rusten, duren en koppen.

### Controles op de laatste stand
Gedaan om 22:36 op precies de code die nu op `main` staat (`005ff63`):
- `tests.sh`: 1424 geslaagd, 0 mislukt, 4 nog te doen. CI groen.
- Devils Galop: 102 van 102 maten goed, 250 van 250 noten, voortekens 64 van 64.
- Galop met `echte-controle.sh`: loopt door tot "klaar". Die controle gaat via de server, niet via de herkenning in de browser; hij meldt nog te korte maten (15, 40, 43).

### Nog niet gedaan
- Met het oog nagaan of carol (136 naar 30) en highland (48 naar 10) echt beter zijn. Een grote daling kan ook betekenen dat maten kloppend gemaakt zijn met verkeerde noten.
- Distant, Renaissance, Galop en Devils Galop door de browser halen, bewerken en exporteren buiten de proefmodus.

## 3. Wat er vannacht gebeurt
Per golf lopen de pakketten tegelijk; ze raken elkaars bestanden niet. Pakketten met hetzelfde bestand lopen na elkaar.

### Golf A: controleren wat er nu staat (22:45 tot ongeveer 23:30)
| Nr | Pakket | Wie | Klaar als |
|---|---|---|---|
| A1 | Steekproef carol en highland: 20 herstelde maten naast de scan leggen | orkestrator | bekend is hoeveel er echt goed zijn; bij meer dan een kwart fout het herstel strenger maken |
| A2 | Browserproef met Distant, Renaissance, Galop, Devils en een JBIG2-scan: openen, noot verbeteren, afspelen, bewaren, herladen, MusicXML en pdf exporteren | agent, alleen kijken | lijst met fouten, met stap en schermafbeelding |

### Golf B: herkenning (vanaf 22:45, naast golf A)
| Nr | Pakket | Bestanden | Klaar als |
|---|---|---|---|
| B1 | Maatsoort: flugel werd als 4/4 gelezen in plaats van 3/4. Dat gaf eerder 137 foute maten; na de laatste wijzigingen niet opnieuw geteld, dus begin met nagaan of het nog zo is. Op de antwoordbladen speelt dit bijna alleen bij Petaluma (545 van 572) | `kop.mjs` | flugel duidelijk lager, geen stuk slechter |
| B2 | Voortekens: een kruis of mol wordt als herstellingsteken gelezen (samen ongeveer 500 keer, vooral in Petaluma). Ga eerst na of het op echte scans voorkomt; zo niet, dan achteraan | `voortekens.mjs` | fouten bij voortekens in Leipzig, Bravura, Leland en Gootville (nu 121) minstens gehalveerd, Devils 64 van 64 |
| B3 | Valse koppen: zwarte koppen op vlaggen en korte balken, cijfers van een maatsoortwissel, bol van de achtste rust | `koppen.mjs` | minder foute maten in flugel, sand en gothique, "extra" niet hoger, Devils 250 van 250 |
| B4 | Rusten op echte scans: punten die als rust gelezen worden (gothique, sand). Gemiste achtste rusten (118) zitten bijna allemaal in Petaluma en komen daarna | `rusten.mjs` | minder foute maten in gothique en sand, geen gemiste rust erbij |

**Volgorde:** B1 en B3 eerst, want daar zit de meeste winst op echte scans. Petaluma is een apart pakket voor als de rest klaar is.

Na B1: voortekening van 2 tekens die als 0 gelezen wordt (171 keer, vooral Petaluma) en Petaluma-cijfers, ook in `kop.mjs` en `cijfers.mjs`. Na B3: duren (`duren.mjs`: gepunteerde achtste met zestiende, 1/16 als 1/8). `sjablonen.json` mag maar één pakket tegelijk wijzigen.

### Golf C: editor (naast golf B)
| Nr | Pakket | Bestanden | Klaar als |
|---|---|---|---|
| C1 | De maatsoortkeuze in de balk laat noten die niet passen stil vallen | `app/public/js/` | geen noot verdwijnt zonder melding, met test |
| C2 | Conceptbalk en maatbalk samenvoegen (nu ongeveer 360 van 719 px op 1366x768); springen naar een maat houdt rekening met het vaste lint | `app/public/` | hooguit een derde van de hoogte, gekozen maat zichtbaar |
| C3 | Telefoon: partituur en nakijkbalk staan pas op 2087 px onder de paletten; titel en export onbereikbaar in een klein scrollvak | `app/public/` | noten zonder lang scrollen in beeld op 375x812, export bereikbaar |

C1, C2 en C3 raken dezelfde map: één agent, na elkaar. Wat A2 vindt, sluit hierop aan en gaat voor.

### Golf D: rest (als B en C gemerged zijn)
- Cijfers boven meermaatsrusten; Masque-balk 0 waar een herstelteken als rust van 4 maten gelezen wordt.
- Samengevoegde maten (`maten.mjs`) en gemiste hele noten op een lijn (`koppen.mjs`).
- `herken-worker.js` ontcijfert elke strook twee keer en verkleint stroken los van elkaar.
- Losse onzekere noten tellen niet als twijfelmaat; een goedgekeurde maat blijft in de meldingen staan.
- Lijnen weghalen is ongeveer vijf keer trager geworden: sneller maken zonder ander resultaat.
- Daarna `taken-en-plannen/voorraad.md`.

### Eindcontrole (07:15 tot 08:00)
Zoals in de skill `nachtplan`, startcommit `3868e77`: `tests.sh`, `node automatisering/regels-controle.mjs --basis 3868e77 --maxregels 100000`, Galop, Devils, beide metingen, de app op vijf schermmaten, `stand.md` en `voorraad.md` bijwerken, verslag `taken-en-plannen/nacht/rapport-2026-12-23.md`, kopie in de vault, dan stoppen.

Niet vannacht: statische site (A4), Google-login (A5), nieuwe bibliotheken, Finale bedienen.

## 4. Zo werk je
- Elke agent krijgt een eigen worktree vanaf verse `origin/main`, een issue **zonder labels** (de hartslag start anders zelf een wachtrij), de exacte bestanden en de criteria uit de tabel. De agent maakt een PR.
- **De orkestrator meet zelf na.** Een agent haalt een meeteis op echte scans vaak niet of meet op een oude basis. Voeg de PR lokaal samen met `main` en meet die combinatie.
- Een wijziging gaat alleen door als de testset beter wordt, geen stuk duidelijk slechter en Devils helemaal goed blijft. Kijk bij een grote winst ook naar een paar uitsneden van de scan.
- Bij grote wijzigingen eerst een review door een aparte agent. Bij wijzigingen in het scherm kijken in de browser (1366 en 375 px). CI groen, dan zelf mergen. Niet op Mels wachten.
- Vier tot zes agents tegelijk is genoeg: de pc is ook voor Mels in gebruik. Draai `tests.sh` niet tegelijk met een meting; dat gaf eerder valse fouten.
- Stop alleen programma's die je zelf gestart hebt.
- Het repo is openbaar: geen partituren, e-mailadressen of accountnamen. Niets op `main` zonder PR, geen force-push.
- In `C:\SCORE2SOUND` zelf staat een oude branch en een verwijderd `scheduled_tasks.lock`: laten staan, niet committen. `app/accounts/` en `app/projecten/` niet aanraken.
- Van de makers van Audiveris alleen handleiding en literatuur gebruiken, nooit de broncode (AGPL).

## 5. Meten
Uitvoeren vanuit een worktree met `node_modules`. `HERK` wijst eventueel naar een andere map `app/src/herkenning` (niet naar de wortel van het repo).

```bash
B=C:/Users/mels1/s2s-testset/meting-nacht
# echte scans, ongeveer 20 tot 50 seconden
node automatisering/herkenning-meting/testset.mjs C:/Users/mels1/s2s-testset --vorige $B/echt-alles.json --uit $B/echt-nieuw.json
# antwoordbladen, ongeveer 1 minuut
node automatisering/herkenning-meting/antwoordbladen.mjs --vorige $B/antw-alles.json --uit $B/antw-nieuw.json
# Devils: balkkoppen 17/17, koppen 250/250, voortekens 64/64; opbouw 102 maten
node automatisering/herkenning-meting/devils-galop.mjs C:/Users/mels1/s2s-testset/devils
node automatisering/herkenning-meting/opbouw-devils-galop.mjs C:/Users/mels1/s2s-testset/devils
bash automatisering/echte-controle.sh "C:/Brassmuziek PDF/04 - Galop 2nd Cornet.pdf"
```

- `echt-alles.json` en `antw-alles.json` zijn de basis van nu. `GEEN_MAATDUUR=1` zet het maatduurherstel uit; meet herkenning ook zo, want het herstel kan fouten verbergen.
- Uitsnede van een scan: `python -I C:/Users/mels1/s2s-testset/meting-nacht/blad.py <pdf> <uit.png> x0,y0,x1,y1`.
- Browserproef: zie geheugen `proefscan-in-browser`. Wacht tot `input[type=file]` bestaat, haal `_proef-*.pdf` daarna weg uit `app/public/`, en gebruik een eigen poort (niet 5175).

## 6. Al geprobeerd en verworpen
- Koppen: grens van 2,4 lijnafstand voor waardestrepen; halve noten kiezen op het gewone sjabloon zonder extra eisen; stok alleen als hij bijna loodrecht staat.
- Duren: alleen losse flarden filteren; alleen hysterese; een onaf eindsegment meetellen; de buurkolom zonder beperking.
- Rusten: cijferfilter zonder de eis van een maatstreep.

## 7. Open punten
- Claude 2: de inlog is verlopen. Alleen Mels kan dat herstellen. Tot dan doen eigen agents het werk.
- De worktrees van de vorige agents onder `.claude/worktrees/` staan er nog. Hun PR's zijn gemerged; opruimen kan bij de eindcontrole, na een blik op `git status` per map.
- In de vault ontbreken `Testmateriaal.md` en `Meetresultaten.md`, en het logboek van 22 december is kort.

## 8. Startopdracht voor de nieuwe chat
> Jij bent vannacht de orkestrator van SCORE2SOUND tot 08:00. Lees `taken-en-plannen/nacht/overdracht-2026-12-22.md` op `origin/main` en voer het uit met eigen agents, volgens de skill `nachtplan`. Begin met golf A en B tegelijk. Meet elke PR zelf na en merge bij groen. Stel geen vragen. Om 07:15 begint de eindcontrole, om 08:00 stop je.
