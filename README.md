# crawl-scan-tool

## Setup

```bash
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
(cd app-scanner && npm install)
```

Optional environment variables:

- `CRAWLS_DIR`: where crawl url lists are written (default: `./crawls`)
- `SCANNER_HEADLESS=true`: run the scanner without opening a visible Chrome window

Scan results are written to `app-scanner/scans/<file prefix>/<timestamp>/`. The S3 upload step runs only if `app-scanner/scripts/aws-s3.sh` exists (it is gitignored); otherwise it is skipped.

## Local API server (for the axe-scan frontend)

`server/` is a small Node server that the frontend can use in place of the old AWS Lambdas. It reads results from `app-scanner/scans/` and starts new crawls.

```bash
(cd server && npm install && npm start)   # http://127.0.0.1:3000
```

It uses `venv/bin/python` if it exists, and `python3` if not. It always sets `SCANNER_HEADLESS=true`. Environment variables:

- `PORT` (default `3000`)
- `HOST` (default `127.0.0.1`). Keep it on loopback, because the server starts processes on request.
- `PYTHON`: the Python used to run `app-crawler/main.py`
- `SCAN_TIMEOUT_MINUTES` (default `60`)
- `ALLOWED_ORIGINS`: comma-separated browser origins allowed to call the API (default `http://localhost:4200,http://127.0.0.1:4200`)

The server refuses three kinds of request, so other websites open in your browser can't use it:

- requests addressed to any host name other than `localhost`, `127.0.0.1` or `[::1]` (403)
- requests whose `Origin` isn't on the allowed list (403)
- POSTs that aren't `application/json` (415)

Endpoints:

| Method and path | Query or body | Returns |
|---|---|---|
| `GET /api/scannedSiteList` | none | `{ prefixes: [{ prefix: siteName }] }` |
| `GET /api/singleSiteAllScans` | `siteName` | `{ siteFolders: [{ prefix: "2026-12-10T04-44-37.332Z" }] }` |
| `GET /api/scannedSingleSiteMappingS3` | `siteName`, `folderName` | that scan's `results.json` |
| `GET /api/singleSiteSingleScan` | `siteName`, `folderName`, `scanFile` | that page's `scan_N.json` |
| `POST /api/scans` | `{ siteName, url }` | `202` with the job; `409` if a scan is already running |
| `GET /api/scans/:jobId` | none | `{ jobId, status: running\|done\|failed, siteName, url, scanFolder?, error?, startedAt, finishedAt? }` |

How the server treats scans:

- A scan counts as finished once its folder has a `results.json`. Folders without one are left out of the listings.
- Scan folder `prefix` values are bare folder names, with no leading `/`.
- Only one scan runs at a time. Job status is held in memory, so it is lost when the server restarts. The scan results on disk are kept.
- The `url` must use a dotted domain name. The crawler's `allow_domains` check doesn't match `localhost` or IP addresses.

Run the tests with `(cd server && npm test)`.

## Running the Crawling and Scanning workflow

- run: `python3 app-crawler/main.py -fp <your file prefix> -url <url to crawl>`
- Example: `python3 app-crawler/main.py -fp magz-a11y -url https://www.magzb.ca`
- the File prefix is simply the name of the folder/files (without the extension) for your crawl
- url should be formatted to include the protocol: `https://`

1. The scrapy crawling will happen on the url to collect all the webpages containing the same path
2. A text file containing a list of valid urls will be generated
3. The scanning tool then runs, and launches a Chrome browser
4. The axe accessibility script is injected, and each url will generate a JSON result
5. After all the pages have been scanned, a master JSON file will be generated that contains:
   a) a sum of total violations
   b) a count of violation types
   c) a mapping of urls to their respective JSON result file
6. The AWS s3 script is then execute to upload these results to the cloud
