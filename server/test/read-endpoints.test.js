import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';

const scansDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'scans');
const app = createApp({ scansDir });

const get = async (url) => {
  const res = await app.request(url);
  return { status: res.status, body: await res.json() };
};

describe('GET /api/scannedSiteList', () => {
  test('lists only sites that have at least one finished scan', async () => {
    const { status, body } = await get('/api/scannedSiteList');
    assert.equal(status, 200);
    assert.deepEqual(body, { prefixes: [{ prefix: 'example.com' }] });
  });

  test('returns an empty list when the scans folder does not exist', async () => {
    const empty = createApp({ scansDir: path.join(scansDir, 'does-not-exist') });
    const res = await empty.request('/api/scannedSiteList');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { prefixes: [] });
  });
});

describe('GET /api/singleSiteAllScans', () => {
  test('lists finished scan folders as bare names, oldest first', async () => {
    const { status, body } = await get('/api/singleSiteAllScans?siteName=example.com');
    assert.equal(status, 200);
    assert.deepEqual(body, {
      siteFolders: [
        { prefix: '2026-12-10T04-44-37.332Z' },
        { prefix: '2026-12-11T01-00-00.000Z' },
      ],
    });
  });

  test('404s for an unknown site', async () => {
    const { status } = await get('/api/singleSiteAllScans?siteName=nope.example');
    assert.equal(status, 404);
  });

  test('400s when siteName is missing', async () => {
    const { status } = await get('/api/singleSiteAllScans');
    assert.equal(status, 400);
  });
});

describe('GET /api/scannedSingleSiteMappingS3', () => {
  test('returns the results.json summary', async () => {
    const { status, body } = await get(
      '/api/scannedSingleSiteMappingS3?siteName=example.com&folderName=2026-12-10T04-44-37.332Z'
    );
    assert.equal(status, 200);
    assert.equal(body.totalViolations, 2);
    assert.deepEqual(body.scannedPages, [{ url: 'https://example.com/', filename: 'scan_0.json' }]);
  });

  test('404s for a scan that has not finished', async () => {
    const { status } = await get(
      '/api/scannedSingleSiteMappingS3?siteName=example.com&folderName=2026-12-12T09-30-00.000Z'
    );
    assert.equal(status, 404);
  });
});

describe('GET /api/singleSiteSingleScan', () => {
  test('returns the raw axe output for one page', async () => {
    const { status, body } = await get(
      '/api/singleSiteSingleScan?siteName=example.com&folderName=2026-12-10T04-44-37.332Z&scanFile=scan_0.json'
    );
    assert.equal(status, 200);
    assert.equal(body.url, 'https://example.com/');
    assert.equal(body.violations[0].id, 'color-contrast');
  });

  test('404s for a missing scan file', async () => {
    const { status } = await get(
      '/api/singleSiteSingleScan?siteName=example.com&folderName=2026-12-10T04-44-37.332Z&scanFile=scan_9.json'
    );
    assert.equal(status, 404);
  });
});

describe('path safety on read endpoints', () => {
  const cases = [
    ['siteName with ..', '/api/singleSiteAllScans?siteName=..'],
    ['siteName with a slash', '/api/singleSiteAllScans?siteName=example.com%2F..'],
    ['folderName escaping the site', '/api/scannedSingleSiteMappingS3?siteName=example.com&folderName=..%2F..%2F..'],
    ['scanFile escaping the folder', '/api/singleSiteSingleScan?siteName=example.com&folderName=2026-12-10T04-44-37.332Z&scanFile=..%2Fresults.json'],
    ['scanFile that is not json', '/api/singleSiteSingleScan?siteName=example.com&folderName=2026-12-10T04-44-37.332Z&scanFile=scan_0.txt'],
    ['absolute scanFile', '/api/singleSiteSingleScan?siteName=example.com&folderName=2026-12-10T04-44-37.332Z&scanFile=%2Fetc%2Fpasswd'],
  ];
  for (const [name, url] of cases) {
    test(`400s for ${name}`, async () => {
      const { status } = await get(url);
      assert.equal(status, 400);
    });
  }
});
