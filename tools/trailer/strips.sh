#!/bin/bash
# strips.sh out.jpg fps cols clip... : film strips, one row per clip
cd "${TRAILER_WORK:-$(dirname "$0")/../../.shots/trailer}"; o=$1; f=$2; c=$3; shift 3; a=(); n=0; l=""; for i in "$@"; do ffmpeg -y -loglevel error -i clips/$i.mkv -vf "fps=$f,scale=$((1920/c)):-1,tile=${c}x1" -frames:v 1 strip-$i.png; a+=(-i strip-$i.png); l+="[$n]"; n=$((n+1)); done; if [ $n = 1 ]; then ffmpeg -y -loglevel error "${a[@]}" $o; else ffmpeg -y -loglevel error "${a[@]}" -filter_complex "${l}vstack=$n" $o; fi; rm -f strip-*.png
