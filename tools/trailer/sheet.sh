#!/bin/bash
# sheet.sh out.jpg cols width files... : contact sheet
o=$1; c=$2; w=$3; shift 3; a=(); f=""; n=0; for i in "$@"; do a+=(-i "$i"); f+="[$n]scale=$w:-1,setsar=1[v$n];"; n=$((n+1)); done; l=""; for ((k=0;k<n;k++)); do l+="[v$k]"; done; h=$((w*9/16)); lay=""; for ((k=0;k<n;k++)); do lay+="$((k%c*w))_$((k/c*h))|"; done
if [ $n = 1 ]; then ffmpeg -y -loglevel error "${a[@]}" -vf scale=$w:-1 "$o"; else ffmpeg -y -loglevel error "${a[@]}" -filter_complex "${f}${l}xstack=inputs=$n:layout=${lay%|}:fill=black" "$o"; fi
