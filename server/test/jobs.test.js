import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createJobRunner } from '../src/jobs.js';

const fakeCrawler = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'fake-crawler.js');

let scansDir;
let jobs;
let app;

const makeRunner = (options = {}) =>
  createJobRunner({
    scansDir,
    command: [process.execPath, fakeCrawler],
    env: { SCANS_DIR: scansDir },
    ...options,
  });

const post = (body) =>
  app.request('/api/scans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const waitForJob = async (id) => {
  for (let i = 0; i < 200; i++) {
    const job = jobs.get(id);
    if (job.status !== 'running') return job;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('job did not finish');
};

beforeEach(() => {
  scansDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scans-'));
  jobs = makeRunner();
  app = createApp({ scansDir, jobs });
});

afterEach(() => {
  jobs.stopAll();
  fs.rmSync(scansDir, { recursive: true, force: true });
});

describe('POST /api/scans', () => {
  test('starts a scan and returns 202 with a job id', async () => {
    const res = await post({ siteName: 'example.com', url: 'https://example.com/ok' });
    assert.equal(res.status, 202);
    const body = await res.json();
    assert.match(body.jobId, /^[0-9a-f-]{36}$/);
    assert.equal(body.status, 'running');
    assert.equal(body.siteName, 'example.com');
  });

  test('marks the job done and names the new scan folder', async () => {
    const { jobId } = await (await post({ siteName: 'example.com', url: 'https://example.com/ok' })).json();
    const job = await waitForJob(jobId);
    assert.equal(job.status, 'done');
    assert.ok(fs.existsSync(path.join(scansDir, 'example.com', job.scanFolder, 'results.json')));
  });

  test('marks the job failed with the end of stderr when the crawl exits non-zero', async () => {
    const { jobId } = await (await post({ siteName: 'example.com', url: 'https://example.com/fail' })).json();
    const job = await waitForJob(jobId);
    assert.equal(job.status, 'failed');
    assert.match(job.error, /something broke in the crawler/);
  });

  test('marks the job failed when the crawl exits 0 but writes no results', async () => {
    const { jobId } = await (await post({ siteName: 'example.com', url: 'https://example.com/no-results' })).json();
    const job = await waitForJob(jobId);
    assert.equal(job.status, 'failed');
    assert.match(job.error, /no scan results/i);
  });

  test('ignores a finished scan that was already there before the job started', async () => {
    const old = path.join(scansDir, 'example.com', '2020-01-01T00-00-00.000Z');
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(path.join(old, 'results.json'), '{}');
    const { jobId } = await (await post({ siteName: 'example.com', url: 'https://example.com/no-results' })).json();
    const job = await waitForJob(jobId);
    assert.equal(job.status, 'failed');
  });

  const resultsOf = (job) =>
    JSON.parse(fs.readFileSync(path.join(scansDir, job.siteName, job.scanFolder, 'results.json'), 'utf8'));

  test('passes the requested level to the crawler', async () => {
    const res = await post({ siteName: 'example.com', url: 'https://example.com/ok', level: 'aaa' });
    const { jobId, level } = await res.json();
    assert.equal(level, 'aaa');
    const job = await waitForJob(jobId);
    assert.equal(resultsOf(job).level, 'aaa');
  });

  test('defaults the level to aa', async () => {
    const res = await post({ siteName: 'example.com', url: 'https://example.com/ok' });
    const { jobId, level } = await res.json();
    assert.equal(level, 'aa');
    const job = await waitForJob(jobId);
    assert.equal(resultsOf(job).level, 'aa');
  });

  test('409s while another scan is running', async () => {
    await post({ siteName: 'example.com', url: 'https://example.com/hang' });
    const res = await post({ siteName: 'other.example', url: 'https://other.example/ok' });
    assert.equal(res.status, 409);
  });

  test('accepts a new scan once the previous one has finished', async () => {
    const first = await (await post({ siteName: 'example.com', url: 'https://example.com/ok' })).json();
    await waitForJob(first.jobId);
    const res = await post({ siteName: 'example.com', url: 'https://example.com/ok' });
    assert.equal(res.status, 202);
  });

  test('fails a scan that runs past the timeout', async () => {
    jobs = makeRunner({ timeoutMs: 200 });
    app = createApp({ scansDir, jobs });
    const { jobId } = await (await post({ siteName: 'example.com', url: 'https://example.com/hang' })).json();
    const job = await waitForJob(jobId);
    assert.equal(job.status, 'failed');
    assert.match(job.error, /timed out/i);
  });

  const invalid = [
    ['a missing siteName', { url: 'https://example.com' }],
    ['a siteName with a slash', { siteName: '../etc', url: 'https://example.com' }],
    ['a siteName starting with a dash', { siteName: '-rf', url: 'https://example.com' }],
    ['a missing url', { siteName: 'example.com' }],
    ['a non-http url', { siteName: 'example.com', url: 'file:///etc/passwd' }],
    ['a url that does not parse', { siteName: 'example.com', url: 'not a url' }],
    ['a localhost url', { siteName: 'example.com', url: 'http://localhost:4200' }],
    ['a bare IP url', { siteName: 'example.com', url: 'http://127.0.0.1/' }],
    ['an unknown level', { siteName: 'example.com', url: 'https://example.com', level: 'aaaa' }],
    ['a level that is not a string', { siteName: 'example.com', url: 'https://example.com', level: 2 }],
  ];
  for (const [name, body] of invalid) {
    test(`400s for ${name}`, async () => {
      const res = await post(body);
      assert.equal(res.status, 400);
      assert.ok((await res.json()).error);
    });
  }

  test('400s for a body that is not JSON', async () => {
    const res = await app.request('/api/scans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'nope',
    });
    assert.equal(res.status, 400);
  });
});

describe('GET /api/scans/:jobId', () => {
  test('returns the job status', async () => {
    const { jobId } = await (await post({ siteName: 'example.com', url: 'https://example.com/ok' })).json();
    await waitForJob(jobId);
    const res = await app.request(`/api/scans/${jobId}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'done');
    assert.equal(body.siteName, 'example.com');
    assert.ok(body.scanFolder);
  });

  test('404s for an unknown job', async () => {
    const res = await app.request('/api/scans/00000000-0000-0000-0000-000000000000');
    assert.equal(res.status, 404);
  });
});
