#!/bin/bash
# Regenerates verification/gear/: charge tiers + releases, each weapon's combo and L3 finisher,
# every claim sequence beat, gear contact sheets at four angles, the page with the panel.
# Needs the dev server on :3190 (or BASE_URL / PORT).
set -e
cd "$(dirname "$0")/.."
OUT=${1:-verification/gear}
WEAPON=0 TAG=charge node scripts/shot.mjs $OUT/charge charge
for w in 1 2 3; do WEAPON=$w GEAR=7 node scripts/shot.mjs $OUT/weapons weapons; done
pre=""
for i in 0 1 2 3 4 5; do ITEM=$i PRE=$pre node scripts/shot.mjs $OUT/claim claim; pre="$pre${pre:+,}$i"; done
ITEM=0 CLEAR=1 TAG=study_rootbreaker node scripts/shot.mjs $OUT/claim claim
for l in 29 30 31; do node scripts/gearsheet.mjs $OUT/sheets $l idle,charge,atk2,chargeL3,claim,claimEnd 0,45,135,180 3; done
node scripts/gearsheet.mjs $OUT/sheets 2 atk0,atk1,atk2,chargeL3 0,45,135 3
node scripts/shot.mjs $OUT gearplay
GRANT=1 TAG=page_panel node scripts/shot.mjs $OUT page
