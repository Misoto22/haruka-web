#!/bin/sh
# Builds the graphics card for the website into src/card/drawing and src/card/translator.
# Needs the Rust target wasm32-unknown-unknown and `pnpm install` for wasm-opt. Does nothing if neither the sources nor what they need changed.
set -e
cd "$(dirname "$0")"
now=$(cat Cargo.lock Cargo.toml build.sh src/* | cksum)
if [ "$(cat target/made 2>/dev/null)" = "$now" ] && [ -f ../src/card/drawing/haruka_card_bg.wasm ] && [ -f ../src/card/translator/haruka_card_bg.wasm ]; then exit 0; fi
# It must be of the very version that the program was built with; the first time it is built here.
version=$(sed -n '/^name = "wasm-bindgen"$/{n;s/version = "\(.*\)"/\1/p;}' Cargo.lock)
bind=wasm-bindgen
if [ "$($bind --version 2>/dev/null)" != "wasm-bindgen $version" ]; then
  bind="$PWD/target/tools/bin/wasm-bindgen"
  [ "$("$bind" --version 2>/dev/null)" = "wasm-bindgen $version" ] || cargo install --quiet --locked --root target/tools wasm-bindgen-cli --version "$version"
fi
make() {
  cargo build --release --quiet --lib --target wasm32-unknown-unknown --target-dir "target/$1" --features "$1"
  "$bind" --target web --out-dir "../src/card/$1" "target/$1/wasm32-unknown-unknown/release/haruka_card.wasm"
  ../node_modules/.bin/wasm-opt "$2" "../src/card/$1/haruka_card_bg.wasm" -o "../src/card/$1/haruka_card_bg.wasm"
}
make drawing -O3 & one=$!
make translator -Oz & other=$!
wait $one
wait $other
echo "$now" > target/made
