#!/bin/sh
# Usage: ./check.sh http://127.0.0.1:8791   (server must already be running)
BASE=${1:?usage: check.sh BASE_URL}
ORIGIN='Origin: http://other.example'
fails=0

req() { curl -sS --max-time 10 -H "$ORIGIN" -w ' HTTP %{http_code}' "$@" | tr -d '\n'; }
step() { # name, expected pattern, actual
  if printf '%s' "$3" | grep -Eq -- "$2"; then r=PASS; else r=FAIL; fails=$((fails+1)); fi
  printf '%s %s: %s\n' "$r" "$1" "$3"
}
post() { req -X POST -H 'Content-Type: application/json' -d "$1" "$BASE/api/cards"; }

created=$(post '{"listing":"4711","answers":{"pets":"yes","floor":"2","still_free":"yes"},"consent":true,"consent_version":"1"}')
CODE=$(printf '%s' "$created" | sed -n 's/.*"code":"\([^"]*\)".*/\1/p')
TOKEN=$(printf '%s' "$created" | sed -n 's/.*"edit_token":"\([^"]*\)".*/\1/p')
step create '"code":"FW-.*HTTP 201' "$(printf '%s' "$created" | sed 's/"edit_token":"[^"]*"/"edit_token":"<redacted>"/')"
step read '"known":true.*"pets":"yes".*"source":"answer card".*HTTP 200' "$(req "$BASE/api/cards/$CODE?listing=4711")"
step other_listing '^\{"known":false,"reason":"other_listing"\} HTTP 200' "$(req "$BASE/api/cards/$CODE?listing=9999")"
step unknown_code '^\{"known":false\} HTTP 200' "$(req "$BASE/api/cards/FW-ZZZZ?listing=4711")"
step no_consent 'consent.*HTTP 400' "$(post '{"listing":"4711","answers":{"pets":"yes"},"consent_version":"1"}')"
step free_text 'not an allowed code.*HTTP 400' "$(post '{"listing":"4711","answers":{"pets":"call me on Tuesday"},"consent":true,"consent_version":"1"}')"
step delete '"deleted":true.*HTTP 200' "$(req -X DELETE -H "X-Edit-Token: $TOKEN" "$BASE/api/cards/$CODE")"
step read_after_delete '^\{"known":false\} HTTP 200' "$(req "$BASE/api/cards/$CODE?listing=4711")"
page=$(curl -sS --max-time 10 "$BASE/" | tr '\n' ' ')
has() { if printf '%s' "$page" | grep -q -- "$1"; then echo yes; else echo no; fi; }
step page_test_notice '^yes$' "$(has '<body> *<p><strong>Dies ist eine Testseite')"
step page_code_in_chat '^yes$' "$(has 'Schreiben Sie den Code selbst in den Chat')"
step page_not_in_listing '^no$' "$(has 'nur den Code in Ihre Anzeige')"
echo "failed steps: $fails"
[ "$fails" -eq 0 ]
