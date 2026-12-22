# SCORE2SOUND: afspraken voor Claude

> Draai je als uitvoerder via `automatisering/werkpakket.sh` (label `agent-claude`)? Dan geldt dit bestand niet voor jou: volg `AGENTS.md` en de taak.

Teksten met Mels in het Nederlands, rustig en concreet.

## Rollen
- Claude 1 (deze sessie) plant, bouwt zelf mee (lastige stukken, afstellen op echte scans), schrijft taken met acceptatiecriteria en tests, en controleert PR's.
- Claude 2 (`agent-claude`, het tweede account) bouwt taken op eigen branches, twee tegelijk; inlog in `~/.claude-uitvoerder`, opnieuw inloggen met `automatisering/claude-inloggen.ps1` (doet Mels). `automatisering/werkpakket.sh` doet controleren, committen, pushen, PR, labels en mergen.
- Codex (`agent-codex`) maakt alleen ontwerpen (schetsen, opmaakvoorstellen) in `taken-en-plannen/ontwerp/`, nooit code. Andere modellen gebruiken we niet, en er is geen reserve: ligt Claude 2 eruit, dan blijft de taak klaarstaan of doet Claude 1 hem.
- Mels is eigenaar: geld, abonnementen, inloggen, tokens, branch protection. Wacht nooit op Mels: meld het plan en ga door.

## Bij elke nieuwe chat
Lees `taken-en-plannen/plannen/stand.md` (klein) en draai `bash automatisering/hartslag.sh` en `bash automatisering/review.sh`. Werk de stand bij aan het eind. Start een nieuwe chat per fase of nacht.

## Van idee naar taken
- Idee van Mels: skill `idee`. Nachtplan: skill `nachtplan`. Werkwijze en commando's: `automatisering/WERKWIJZE.md`; voorraad: `taken-en-plannen/voorraad.md`.
- Er staan 4 tot 8 open taken klaar voor Claude 2. Zijn er minder, maak er zonder goedkeuring bij en start `bash automatisering/werkpakketten.sh --alle` op de achtergrond.
- Taak maken: `bash automatisering/maak-taak.sh --voor claude|codex ...`. Klein, een doel, exacte bestanden, controleerbare criteria; precieze tekst of code in het issue; `--verwacht` voor mechanische wijzigingen. Taken die dezelfde bestanden raken lopen nooit tegelijk. Nieuwe functie: Claude zet eerst de test in de taak.

## PR's controleren (zuinig)
- Het script controleert en merget zelf als alles groen is. Claude leest alleen wat `bash automatisering/review.sh` meldt, en alleen de foutregel of de diff als een controle faalt.
- Doe de controles van het script niet opnieuw; lees geen volledige PR-teksten of logs.
- Afkeuren: korte punten per bestand, `agent-terug` op het issue, script opnieuw starten. `agent-vast`: taak kleiner maken of zelf doen. Verbeter nooit ongemerkt de PR van een agent.
- Wacht op het seintje van een achtergrondtaak; geen wekkers of tussentijds kijken.
- Verandert een PR de interface: een keer in de browser kijken (`.claude/launch.json`, 1366 en 375 px). Na een herkenningsgolf: `automatisering/echte-controle.sh` op Galop.

## Project
Web-app van bladmuziek naar hoorbare, bewerkbare muziek. Start: `npm start` in `app/` (poort 5175). Tests: `bash automatisering/tests.sh`. Opbouw: `AGENTS.md`; muziekmodel: `docs/model.md`; richting: `taken-en-plannen/plannen/2026-11-07-richting.md`. Bibliotheken alleen `verovio`, `fast-xml-parser`, `spessasynth_lib`; een nieuwe alleen met akkoord van Mels.
