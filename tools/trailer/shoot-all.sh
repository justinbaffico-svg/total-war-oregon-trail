#!/bin/bash
# every take, full quality
cd "$(dirname "$0")/../.."; T=tools/trailer
node $T/siege.mjs hero wide guns; node $T/siege.mjs wall sally
node $T/shots.mjs swoop march build diplo conquest offer party event river hunt tomb select end
node $T/factions.mjs shoot; node $T/clash.mjs
node $T/online.mjs boards lobby fight; echo ALL DONE
