#!/bin/sh
# Cuts the covers of the music out of their pictures: sh scripts/covers.sh <folder with the pictures>
# aurora, shadows, spaces and aphelion are the pictures of the tracks at scottbuckley.com.au/library, whose cover lies in a frame;
# rec and cov are GPN-2000-001976 and GPN-2000-001978 of NASA, the Golden Record and its engraved cover.
set -e
to="$(dirname "$0")/../public/music/covers"
mkdir -p "$to"
cut() { ffmpeg -v error -y -i "$from/$1.jpg" -vf "crop=$3,scale=400:400:flags=lanczos" -c:v png -f image2pipe - | cwebp -quiet -q 88 -o "$to/$2.webp" -- -; }
from="$1"
cut aurora aurora 316:316:329:152
cut shadows shadows-and-dust 316:316:329:152
cut spaces the-spaces-between 322:322:326:150
cut aphelion aphelion 316:316:329:152
cut rec record 2244:2244:94:70
cut cov plaque 2139:2139:41:47
