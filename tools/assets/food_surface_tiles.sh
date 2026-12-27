#!/bin/sh
# Package the four generated swatches without serving the production sheet.
set -eu
base=reports/food-journey/references
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
tile(){
 sips -c 600 600 --cropOffset "$2" "$3" "$base/surfaces-v1.png" --out "$tmp/$1.png" >/dev/null
 sips -Z 256 -s format jpeg -s formatOptions 75 "$tmp/$1.png" --out "$base/$1.jpg" >/dev/null
}
tile kr_hotteok 13 13
tile sg_kaya 13 640
tile eg_taameya 640 13
tile sg_chicken 640 640
