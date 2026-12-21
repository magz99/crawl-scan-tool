import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createJobRunner } from './jobs.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// The scanner always writes here (app-scanner/scanner.js), so this is not configurable.
const scansDir = path.join(repoRoot, 'app-scanner', 'scans');
const venvBin = path.join(repoRoot, 'venv', 'bin');

const python = process.env.PYTHON ?? (fs.existsSync(path.join(venvBin, 'python')) ? path.join(venvBin, 'python') : 'python3');
const port = Number(process.env.PORT ?? 3000);
// Loopback only by default: this server starts processes on request.
const hostname = process.env.HOST ?? '127.0.0.1';
const timeoutMinutes = Number(process.env.SCAN_TIMEOUT_MINUTES ?? 60);

const jobs = createJobRunner({
  scansDir,
  command: [python, path.join(repoRoot, 'app-crawler', 'main.py')],
  // crawler-runner.sh calls `scrapy` by name, so the venv's bin must be on PATH.
  env: { PATH: `${venvBin}${path.delimiter}${process.env.PATH}` },
  timeoutMs: timeoutMinutes * 60 * 1000,
  onOutput: (text, job) => process.stdout.write(text.replace(/^(?=.)/gm, `[${job.siteName}] `)),
});

// Browser origins allowed to call the API, comma-separated. Defaults to the Angular dev server.
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').map((o) => o.trim()).filter(Boolean);

const app = createApp({ scansDir, jobs, allowedOrigins });
const server = serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`crawl-scan server on http://${hostname}:${info.port}, reading ${scansDir}`);
});

const shutdown = () => {
  jobs.stopAll();
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
