#!/bin/bash
# Usage: scanner-runner.sh <url file> <site name> <url crawled> [level]
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/../../app-scanner" || exit 1
node scanner.js -urlFile "$1" -siteName "$2" -urlCrawled "$3" -level "${4:-aa}"
