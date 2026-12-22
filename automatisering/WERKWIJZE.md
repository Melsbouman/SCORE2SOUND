# Werkwijze (kort)

Claude 1 plant, bouwt mee en controleert; Claude 2 (tweede account) bouwt taken; Codex maakt alleen ontwerpen; `automatisering/werkpakket.sh` doet de rest. Opzet: `ARCHITECTUUR.md`. De uitgebreide oude tekst staat in de git-geschiedenis.

## Taak maken
`bash automatisering/maak-taak.sh --voor claude|codex ...` (sjabloon: `.github/ISSUE_TEMPLATE/agent-taak.md`). Klein, een doel, exacte bestanden, controleerbare criteria. `--verwacht` met de exacte regels bij mechanische wijzigingen, `--controle` met een opdracht, `--maxregels N`. Nieuwe functie: Claude zet eerst de testcode in de taak. `--voor codex` is alleen voor ontwerpen en weigert bestanden buiten `taken-en-plannen/ontwerp/`.

## Uitvoeren
`bash automatisering/werkpakketten.sh --alle` (Claude 2 met twee taken tegelijk, Codex met een, elk in een eigen kloon). Taken die een bestand delen met lopend werk wachten. Per taak: kiezen, branch `agent/<nr>-<naam>`, agent aanroepen (alleen schrijven), wijzigingen buiten `## Bestanden` terugdraaien, regelcontrole en tests, twee herstelrondes, push, PR, en mergen als de wijziging precies `## Verwacht` is of `## Controle` slaagt en alles groen is (`AIFLOW_AUTOMERGE=uit` zet dat uit). Vastgelopen: `agent-vast` voor Claude 1; na drie op rij stopt de wachtrij. Is de inlog verlopen of de limiet bereikt (exitcode 12), dan stopt de wachtrij en blijft de taak gewoon klaarstaan; de reden staat in `~/.aiflow-status/<uitvoerder>.stop`. Faalt de Action drie keer, dan `agent-vast`.

## Labels
`agent-ready` klaar; `agent-bezig` wordt gebouwd; `agent-review` PR open; `agent-terug` afgekeurd; `agent-vast` script kon niet verder; `agent-claude|codex` wie het doet; `agent-exact` (op de PR) diff is precies `## Verwacht`. Gebruik `agent-terug` nooit om een nieuwe taak voor te trekken.

## Controleren (Claude)
`bash automatisering/review.sh` toont wat nog nodig is. "Action faalt": alleen `gh pr checks <nr>`, dan `agent-terug` met de melding en script opnieuw. `agent-vast`: taak kleiner of zelf doen. Afkeuren: korte punten per bestand. Merge: `gh pr merge <nr> --merge --delete-branch`, issue sluiten.

## Handig
- `bash automatisering/hartslag.sh` zet achtergebleven taken terug, start een stilstaande wachtrij en meldt een verlopen inlog.
- `bash automatisering/tests.sh`; `bash automatisering/echte-controle.sh <pdf> [paginas]` voor een echte herkenning (partituren nooit in de repo).
- Echte partituren staan alleen lokaal (auteursrecht).

## Instellingen
| Variabele | Standaard | Betekenis |
|---|---|---|
| `AIFLOW_ALLEEN` | leeg | alleen de wachtrij van deze uitvoerder (zet `werkpakketten.sh --alle` zelf) |
| `AIFLOW_UITVOERDER` | leeg | dwingt een uitvoerder af, ook boven het label (voor testen) |
| `AIFLOW_TEGELIJK` | `2` | hoeveel taken Claude 2 tegelijk doet |
| `AIFLOW_CODEX_MODEL` | `standaard` | model van het Codex-programma; `standaard` is het model uit `~/.codex/config.toml` |
| `AIFLOW_CLAUDE_MODEL` | `sonnet` | model van Claude Code voor `agent-claude` (tweede account) |
| `AIFLOW_CLAUDE_MAP` | `%USERPROFILE%\.claude-uitvoerder` | configuratiemap met de inlog van het tweede account; inloggen met `claude-inloggen.ps1` |
| `AIFLOW_KLOON` | `/c/Users/mels1/SCORE2SOUND-agent` | aparte kloon voor de agent; met `--alle` komt `-claude` of `-codex` erachter, en `-werker-<k>` voor taken naast elkaar |
| `AIFLOW_STATUS` | `~/.aiflow-status` | map voor de statusbestanden (de mod leest deze) |
| `AIFLOW_HERSTEL` | `2` | hoeveel herstelrondes het script een agent geeft na een fout |
| `AIFLOW_TESTTIJD` | `300` | seconden voordat `tests.sh` hangende tests stopt |
| `AIFLOW_AUTOMERGE` | `exact` | `exact`: het script merget PR's die precies `## Verwacht` zijn en groen; `uit`: Claude beslist altijd |
| `AIFLOW_ACTION` | `aan` | `uit`: bij automatisch mergen niet op de GitHub Action wachten (als Actions niet kan draaien); de eigen controles van het script tellen dan |

De prefix `AIFLOW_` en de map `~/.aiflow-status` komen uit de bron van deze werkwijze. Ze blijven zo, zodat scripts en mod op elkaar blijven passen.

