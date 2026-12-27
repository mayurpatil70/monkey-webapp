#!/usr/bin/env bash
# Runs a command. If it fails, its last lines appear on the build's summary page.
log=$(mktemp)
"$@" 2>&1 | tee "$log"
code=${PIPESTATUS[0]}
if [ "$code" != 0 ]; then
  text=$(grep -E 'ERROR|error|FAIL|Caused' "$log" | head -25; echo ...; tail -5 "$log")
  text=${text//'%'/'%25'}; text=${text//$'\r'/}; text=${text//$'\n'/'%0A'}
  echo "::error::$* failed: $text"
fi
exit "$code"
