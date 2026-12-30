#!/bin/sh
# All files of one browser subject, side by side in one node --test: one summary, and land.py counts its cases.
# $1 is any file of the subject, such as sites/flatwing/flows/capsule.1of6.browser.mjs.
# The only place that says how many Chromes run side by side.
chromes=5
dir=$(dirname "$1") name=$(basename "$1")
# TAP on stdout, because land.py cannot count the "ℹ pass 3" of the spec reporter; spec on stderr, which names the failures.
exec node --test --test-reporter=tap --test-reporter-destination=stdout --test-reporter=spec --test-reporter-destination=stderr --test-concurrency="${CHROMES:-$chromes}" --test-timeout=900000 "$dir/${name%%.*}".*browser.mjs
