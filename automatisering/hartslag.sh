#!/bin/bash
# Bewaakt de wachtrijen van Claude 2 en Codex (ontwerp), start ze als ze stilliggen en meldt in één regel wat aandacht vraagt.
set -u

GH="${GH:-/c/Program Files/GitHub CLI/gh.exe}"
R="${AIFLOW_REPO:-Melsbouman/SCORE2SOUND}"
STATUS="${AIFLOW_STATUS:-$HOME/.aiflow-status}"
DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$STATUS"
WERK="$(mktemp -d)"
trap 'rm -rf "$WERK"' EXIT

if ! "$GH" issue list -R "$R" --state open --limit 100 --json number,labels > "$WERK/issues.json" 2>/dev/null ||
   ! "$GH" pr list -R "$R" --state open --limit 100 --json number > "$WERK/prs.json" 2>/dev/null; then
  echo "ACTIE NODIG: GitHub kon niet worden gelezen"
  exit 0
fi

SAMENVATTING=$(ISSUES="$WERK/issues.json" python -I -X utf8 -c '
import json,os
issues=json.load(open(os.environ["ISSUES"],encoding="utf-8"))
def labels(issue): return {label["name"] for label in issue["labels"]}
open_taken=[i for i in issues if labels(i) & {"agent-ready","agent-terug","agent-bezig","agent-review","agent-vast"}]
vast=[str(i["number"]) for i in open_taken if "agent-vast" in labels(i)]
bezig=sum("agent-bezig" in labels(i) for i in open_taken)
print(len(open_taken),bezig,",".join(vast) or "-")
')
OPEN=${SAMENVATTING%% *}
REST=${SAMENVATTING#* }
BEZIG=${REST%% *}
VAST=${REST#* }

# Draait er op deze computer geen runner, dan is elke taak met agent-bezig blijven hangen (pc uit, venster gesloten):
# zet hem terug, en start de wachtrijen als er werk is. Kan het niet worden vastgesteld, dan gebeurt er niets.
RUNNERS=$(powershell.exe -NoProfile -Command "@(Get-CimInstance Win32_Process -Filter \"Name='bash.exe'\" | ? CommandLine -match 'werkpakket(ten)?\.sh').Count" 2>/dev/null | tr -d '\r')
if [ "$RUNNERS" = "0" ]; then
  for NR in $("$GH" issue list -R "$R" --state open --label agent-bezig --json number --jq '.[].number'); do
    "$GH" issue edit "$NR" -R "$R" --remove-label agent-bezig --add-label agent-ready >/dev/null 2>&1
    rm -f "$STATUS/claude-$NR.json" "$STATUS/codex-$NR.json"
    echo "hersteld: #$NR stond op bezig zonder draaiende runner"
  done
  WACHTEND=$("$GH" issue list -R "$R" --state open --limit 100 --json labels --jq '[.[] | select([.labels[].name] | (index("agent-ready") or index("agent-terug")))] | length' 2>/dev/null)
  if [ "${WACHTEND:-0}" != "0" ]; then
    nohup bash "$DIR/werkpakketten.sh" --alle > "$STATUS/wachtrijen.log" 2>&1 &
  fi
fi

for U in claude codex; do
  if [ -s "$STATUS/$U.stop" ]; then
    NAAM="Codex"; [ "$U" = "claude" ] && NAAM="Claude 2 (inloggen: automatisering/claude-inloggen.ps1)"
    echo "ACTIE NODIG: $NAAM kan niet werken: $(head -n 1 "$STATUS/$U.stop")"
  fi
done

if [ "$VAST" != "-" ]; then
  echo "ACTIE NODIG: agent-vast bij #${VAST//,/, #}"
elif [ "$OPEN" -lt "${AIFLOW_MIN_TAKEN:-8}" ]; then
  echo "ACTIE NODIG: weinig taken ($OPEN open), maak er bij"
else
  REVIEW=$(bash "$DIR/review.sh" 2>&1)
  if echo "$REVIEW" | grep -Eq 'diff lezen|Action faalt'; then
    MELDING=$(echo "$REVIEW" | grep -E 'diff lezen|Action faalt' | head -n 1 | tr '\n' ' ')
    echo "ACTIE NODIG: $MELDING"
  else
    echo "OK: $OPEN open, $BEZIG bezig"
  fi
fi
