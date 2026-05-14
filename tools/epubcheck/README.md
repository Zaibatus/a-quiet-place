# epubcheck

Download the latest epubcheck jar from:
  https://github.com/w3c/epubcheck/releases

Place it here as `epubcheck.jar`:
  tools/epubcheck/epubcheck.jar

Requires Java 11+. On macOS: `brew install openjdk`

Usage:
  pnpm epubcheck path/to/book.epub
  bash tools/epubcheck/run.sh path/to/book.epub
