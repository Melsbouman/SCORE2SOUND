# Nachtplan 22 op 23 december 2026

- Start 20:45, eindtijd 08:00 (Mels), eindcontrole vanaf 07:15. Hoofddoel: PDF-scan naar notatie en editor af; de rest wijkt. Startcommit `3868e77`.
- **Doel:** morgenochtend werkt de hele weg in de browser: een pdf openen, de noten zien, fouten verbeteren, afspelen, bewaren en exporteren. De herkenning maakt duidelijk minder fouten dan vanavond.
- **Uitvoerders:** Claude 1 stuurt eigen agents aan (elk in een eigen worktree) en doet zelf het afstellen op echte scans. Claude 2 doet mee zodra de inlog weer werkt. Codex: geen ontwerpwerk nodig vannacht.
- **Meten:** een verbetering telt pas als de testset (13 stukken) het laat zien en Devils Galop helemaal goed blijft (102 maten, 250 noten).

## Uitgangspunt
Van de 3939 maten kloppen er 1108 niet in maatduur (28%), gemeten zonder opvulling van lege maten. Dat getal zegt niets over toonhoogte; daarvoor komt pakket 6.

| Stuk | Maten | Fout | Stuk | Maten | Fout |
|---|---|---|---|---|---|
| bond | 793 | 78 | highland | 56 | 48 |
| carol | 527 | 136 | jazz | 40 | 39 |
| distant | 128 | 5 | masque | 277 | 111 |
| flugel | 701 | 258 | meditation | 192 | 78 |
| foruntous | 79 | 23 | renaissance | 250 | 57 |
| galop | 105 | 8 | sand | 473 | 115 |
| gothique | 318 | 152 | | | |

## Golf 1 (loopt)
| Nr | Pakket | Wie | Bestanden | Klaar als |
|---|---|---|---|---|
| 1 | Scans die nu niet opengaan: JBIG2, grote beelden, stroken (#1920) | agent | `app/src/pdf/` | de scans uit de testmap geven een beeld, of een eerlijke melding |
| 2 | Hele testset in een keer meten (#1921, PR #1923) | agent | `automatisering/herkenning-meting/` | gebouwd, wacht op controle |
| 3 | App nalopen als gebruiker en fouten herstellen (#1922) | agent | `app/public/` | openen, verbeteren, afspelen, bewaren en exporteren lukken op 1366 en 375 px |
| 4 | Punten achter noten blijven staan bij het weghalen van de notenbalk | Claude 1 | `vormen.mjs` | testset beter, Devils gelijk |

## Golf 2 (na controle van pakket 2)
| Nr | Pakket | Wie | Bestanden | Klaar als |
|---|---|---|---|---|
| 5 | Gedraaide en dubbele bladzijden (Masque) ook in de browser rechtop zetten; nu gebeurt dat alleen in het meetscript | agent | `herken-worker.js`, `keten.mjs` | Masque opent in de browser met noten |
| 6 | Testbladen met een exact antwoord, getekend met Verovio in meerdere notenlettertypen; meet ook toonhoogte en duur | agent | nieuw bestand in `herkenning-meting/` | per lettertype een score voor toonhoogte, duur en rusten |
| 7 | Valse nootkoppen in waardestrepen weghalen | Claude 1 | `koppen.mjs` | minder fouten in Highland en Flugel, nergens duidelijk slechter |

## Golf 3 (volgorde naar wat de meting als grootste fout aanwijst)
| Nr | Pakket | Wie | Bestanden |
|---|---|---|---|
| 8 | Halve en hele noten die beschadigd of gemist worden (Highland, Meditation) | Claude 1 | `koppen.mjs` |
| 9 | Maatsoort C en alla breve lezen | agent | `kop.mjs` |
| 10 | Extra vlaggen en verkeerde duren (Flugel) | Claude 1 | `duren.mjs` |
| 11 | Kwart- en achtste rusten op vage scans (Gothique) | Claude 1 | rusten |
| 12 | Jazz: 15 noten op 40 maten; eerst de oorzaak vinden | agent, alleen onderzoek | geen |
| 13 | Wat pakket 3 vindt maar niet herstelt | agent | volgt |

Twee pakketten op hetzelfde bestand lopen nooit tegelijk: 7, 8, 10 en 11 na elkaar.

## Golf 4 (als er tijd is)
- Cijfers boven meermaatsrusten in de eigen herkenning.
- Statische versie (A4) en Google-login (A5): niet vannacht. Wel: twijfelmaten zichtbaar in de editor en een melding bij handschrift (`jazz` is handgeschreven).
- Daarna de bovenste punten uit `voorraad.md`.

## Finale
- Finale 25 staat op de pc, met ruim 2000 meegeleverde muziekbestanden (.musx). Exporteren naar MusicXML en pdf zou testbladen met een exact antwoord geven, in andere lettertypen dan de onze.
- Dit vraagt bediening van het programma op het scherm en dus toestemming van Mels. Zonder toestemming vervult pakket 6 dezelfde rol.
- Niet: de programmacode van Finale uit elkaar halen, of lettertypen, klanken of muziek van Finale in de app of het repo zetten. De openbare handleiding is wel een bron van ideeën.

## Vaste afspraken voor vannacht
- Elke PR: tests en controles groen, daarna een tweede blik door een aparte agent bij grotere wijzigingen, dan mergen. Bij een wijziging in het scherm ook kijken in de browser.
- Een wijziging die de testset niet verbetert, gaat niet door. De proef en de uitslag komen wel in de vault.
- Bladmuziek blijft buiten het openbare repo.
- Meetresultaten en logboek na elke golf in de vault.

## Eindcontrole (07:15)
Alle tests op `main`, de regelcontrole, Galop en Devils, de app in de browser op vijf schermmaten, `stand.md`, `voorraad.md`, en het verslag `nacht/rapport-2026-12-23.md`.
