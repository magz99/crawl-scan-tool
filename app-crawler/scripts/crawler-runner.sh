#!/bin/bash
# Usage: crawler-runner.sh <project path> <file prefix> <url to crawl> [level]
cd "$1/app-crawler/crawler/spiders" || exit 1
scrapy crawl myspider -a filename="$2" -a url="$3" -a level="${4:-aa}"
