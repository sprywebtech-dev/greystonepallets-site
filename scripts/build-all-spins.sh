#!/usr/bin/env bash
# Rebuilds every pallet's 360 viewer images from exports/pallets into public/spins/<pallet slug>/ (about 5 minutes).
# One pallet: node scripts/build-spin.mjs "exports/pallets/<folder>/images" public/spins/<slug>
set -uo pipefail
cd "$(dirname "$0")/.."
P=exports/pallets
xargs -P3 -L1 node scripts/build-spin.mjs <<LIST
$P/48x40-2-Valve/images public/spins/2-rod-valve-48x40
$P/45x45-nest/images public/spins/45x45-nestable
$P/45x45-Treadlock/images public/spins/45x45-treadlok
$P/48x40-flatdeck-nestable/images public/spins/flatdeck-nestable-48x40
$P/48x45-Auto/images public/spins/auto-45x48
$P/48x40-exp-nest/images public/spins/export-nestable-48x40
$P/37x32/images public/spins/gs-37x32
$P/37x37/images public/spins/gs-37x37
$P/32x40/images public/spins/gs-40x32
$P/48x40GS/images public/spins/gs-48x40
$P/48x45-spl-full-lip/images public/spins/gs-48x45-full-lip
$P/48x45-no-lip/images public/spins/gs-48x45-no-lip
"$P/48x45-SPL-Partial Lip/images" public/spins/gs-48x45-partial-lip
$P/48x40mvp/images public/spins/gs-mvp-48x40
$P/44x30-keg/images public/spins/keg-pallet-44x30
$P/48x40mid-duty-3runners/images public/spins/mid-duty-3-runner-48x40-0-rod
$P/48x40-Nestable-w-runrs/images public/spins/nestable-3-runner
$P/48x48/images public/spins/gs-48x48
"$P/24 - 1100x1200 NEW" public/spins/gs-1100x1200-hd
$P/48X40DualDeck/images public/spins/gs-48x40-dual-deck
$P/48x40handholds/images public/spins/wdp-48x40-5-runner
LIST
