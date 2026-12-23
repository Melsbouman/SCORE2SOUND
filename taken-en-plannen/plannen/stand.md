# Stand (bijgewerkt 23 dec 2026)

## Eerste handelingen in elke chat
- `bash automatisering/hartslag.sh` en `bash automatisering/review.sh`.
- Controleer dat er hooguit één `werkpakketten.sh` draait (PowerShell: `Get-CimInstance Win32_Process -Filter "Name='bash.exe'" | ? CommandLine -match 'werkpakketten'`). Start voor een losse taak: `bash automatisering/werkpakketten.sh` (één wachtrij).
- Richting (sinds 9 nov): alles in de browser, zonder server: eigen herkenning naar het voorbeeld van Audiveris, inloggen met Google (`plannen/2026-11-09-browser-herkenning.md`). Audiveris blijft alleen meetlat op de pc van Mels. Daarvoor: werkende scanner met verbeteren in de editor (`plannen/2026-11-08-scanner.md`). Laatste nachtrapport: `nacht/rapport-2026-12-23.md`. Wensen en open punten: `voorraad.md`.

## Stand na de nacht van 22 op 23 december
Verslag: `nacht/rapport-2026-12-23.md`. Leidraad van die nacht: `nacht/overdracht-2026-12-22.md`.
- De app leest pdf's helemaal in de browser: gescand (ook lagen, JPEG 2000, fax Group 3 en 4, JBIG2) en digitaal (eigen lezer, V1). Liggende, gedraaide en dubbele bladzijden (2 naast elkaar, 2 bij 2) worden rechtgezet en geknipt (`rechtop.mjs`, `bladen.mjs`).
- Volgorde in `herkenPagina` (`keten.mjs`): lijnen weghalen, maten, balkkoppen, koppen (zonder rusten, met stokken aanvullen, schijnkoppen weg), duren, hulplijnen, voortekens, rusten, meermaatsrusten, triolen, hokjes; daarna `opbouw.mjs`.
- Meting per set: maten met een foute duur van alle maten. Dat getal zegt alleen dat de duren in een maat niet optellen; verkeerde koppen ziet het niet. Bekijk dus altijd ook uitsneden naast het origineel.

| Set (stukken) | Begin van de nacht | Nu |
|---|---|---|
| Oefenstukken (13) | 728 van 3940 | 430 van 3472 |
| Nieuw (18) | 2573 van 7282 | 1460 van 6146 |
| Vers (15) | 2424 van 7459 | 1369 van 7522 |
| Extra stukken, `-h` (6) | 1405 van 2346 | 1329 van 3005 |
| Digitale pdf's (12) | 161 van 1775 (als plaatje; de browser kon ze niet openen) | 141 van 1719 |
| Devils Galop (exact antwoord) | goed | 102 van 102 maten, alle koppen, duren en voortekens goed |

- Meten: `automatisering/herkenning-meting/` (`testset.mjs`, `browserbladen.mjs`, `antwoordbladen.mjs`, `devils-galop.mjs`). De scans staan alleen op de pc van Mels, nooit in het repo.
- Regel voor herkennings-PR's: samengevoegd met de nieuwste main meten, de antwoordbladen horen daarbij, en pas mergen als geen stuk duidelijk slechter wordt.
- Volgende stappen: zie `voorraad.md`, Herkenning. Zwakst zijn oude en handgeschreven drukken (Ter Herdenking, Scherzo, Diversions, Festival) en Petaluma op de antwoordbladen.

De stappen van 9 en 10 november staan in de git-geschiedenis van dit bestand.

## Editor: slepen uit het palet (9 nov avond, wens van Mels)
Plan: `plannen/2026-11-09-palet-slepen.md`. Dynamiek, cresc. en dim. komen bij slepen altijd bij de dichtstbijzijnde noot (#1859), een haak op een noot loopt tot de volgende noot (#1858), en slepen uit het palet gaat met een zwevend kaartje (pointer events, ook met een vinger; `app/public/js/views/paletsleep.js`). Let op bij nakijken in de browser: zonder inloggen verbergt de lokale server de partituur (`.inloggen-niet-ingelogd`), en in een verborgen browservenster lopen animaties en requestAnimationFrame niet.

## Werkwijze die werkt (nacht 8 op 9 nov)
- Claude schrijft de code en de tests in een eigen werkkopie (`git worktree add`), meet op de echte stukken (`automatisering/echte-controle.sh` met `VERGELIJK_UIT`), en zet de taak klaar met de exacte diff en de test (`maak-taak.sh --voor claude`, `--test-aanpassen` als een bestaande test mee moet). Het script controleert en merget.
- Na een interfacegolf de app in de browser openen (zie het nachtrapport: vier interfacefouten die de tests niet zagen). `app/test/app-api.test.mjs` bewaakt nu dat elke `app.x` in de browsercode bestaat.
- Een onafhankelijke review (subagent) na een reeks wijzigingen vond acht echte fouten; doen na elke grote wijziging.

## Valkuilen
- De hartslag (Windows-taak, elk uur om :36) start zelf wachtrijen. Pas `automatisering/*.sh` nooit aan terwijl er een `werkpakket.sh` draait.
- Taakcontrole faalt op verwijdertaken en nieuwe mappen (zet een `.gitkeep`).
- Gebruik nooit `agent-terug` om een nieuwe taak voor te trekken.
- Een bestand `nul` in een agent-kloon breekt de schoonmaak (verwijderen met `[System.IO.File]::Delete('\?\...\nul')`).
- Code via een Python-heredoc in de Bash-tool: `\b` wordt een backspace; gebruik raw strings of de Edit-tool. Controleer of een "nieuwe" bestandsnaam vrij is (`app/src/model/triolen.mjs` bestond al).

## Mels moet nog
- Nakijken wat onderaan `nacht/rapport-2026-12-23.md` staat.
- 2 pagina's referentie van African Symphony (MusicXML).
- Besluiten uit `voorraad.md` (Wacht op een besluit van Mels): Audiveris-development, copisteria en PDMX (downloads). Origineel naast de scan: nee; knop Invoegen en paletten met slepen: gebouwd op 9 nov.
