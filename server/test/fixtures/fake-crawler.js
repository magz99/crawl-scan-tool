// Stands in for app-crawler/main.py in tests. Takes the same -fp/-url
// arguments and writes into SCANS_DIR the way the real scanner does.
// The url picks the behaviour: .../ok, .../fail, .../no-results, .../hang
import fs from 'node:fs';
import path from 'node:path';

const arg = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : null);
const siteName = arg('-fp');
const url = arg('-url');
const scansDir = process.env.SCANS_DIR;

if (process.env.SCANNER_HEADLESS !== 'true') {
  console.error('SCANNER_HEADLESS was not set');
  process.exit(3);
}

if (url.endsWith('/fail')) {
  console.error('Traceback: something broke in the crawler');
  process.exit(1);
} else if (url.endsWith('/hang')) {
  setInterval(() => {}, 1000);
} else if (url.endsWith('/no-results')) {
  // The real pipeline exits 0 even when nothing got scanned.
  process.exit(0);
} else {
  const folder = new Date().toISOString().replace(/:/g, '-');
  const dir = path.join(scansDir, siteName, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ urlScanned: url, level: arg('-level') }));
}
