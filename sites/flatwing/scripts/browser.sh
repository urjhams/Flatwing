#!/bin/sh
# All files of one browser subject, side by side in one node --test: one summary, and land.py counts its cases.
# $1 is any file of the subject, such as sites/flatwing/flows/capsule.1of6.browser.mjs.
# The only place that says how many Chromes run side by side.
chromes=3
dir=$(dirname "$1") name=$(basename "$1")
exec node --test --test-concurrency="${CHROMES:-$chromes}" --test-timeout=900000 "$dir/${name%%.*}".*browser.mjs
