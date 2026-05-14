#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JAR="$SCRIPT_DIR/epubcheck.jar"

if [[ ! -f "$JAR" ]]; then
  echo "ERROR: epubcheck.jar not found at $JAR"
  echo "Download from https://github.com/w3c/epubcheck/releases and place it there."
  exit 1
fi

if [[ $# -eq 0 ]]; then
  echo "Usage: $0 <path-to.epub> [<path-to.epub> ...]"
  exit 1
fi

FAILED=0
for epub in "$@"; do
  echo "Checking: $epub"
  if java -jar "$JAR" "$epub"; then
    echo "✓ $epub passed"
  else
    echo "✗ $epub FAILED"
    FAILED=1
  fi
done

exit $FAILED
