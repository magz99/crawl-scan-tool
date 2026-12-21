import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';

const scansDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'scans');

// A job runner that never spawns anything: these tests only check the guard.
const started = [];
const jobs = {
  start: async (req) => {
    started.push(req);
    return { jobId: '1', status: 'running', ...req };
  },
  get: () => undefined,
};
const app = createApp({ scansDir, jobs, allowedOrigins: ['http://localhost:4200'] });
const body = JSON.stringify({ siteName: 'example.com', url: 'https://example.com' });

describe('requests from other sites are refused', () => {
  test('a POST without a JSON content type gets 415 and starts nothing', async () => {
    const before = started.length;
    const res = await app.request('/api/scans', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body });
    assert.equal(res.status, 415);
    assert.equal(started.length, before);
  });

  test('a POST from an unknown origin gets 403', async () => {
    const res = await app.request('/api/scans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body,
    });
    assert.equal(res.status, 403);
  });

  test('a POST from an allowed origin is accepted', async () => {
    const res = await app.request('/api/scans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', Origin: 'http://localhost:4200' },
      body,
    });
    assert.equal(res.status, 202);
  });

  test('a read addressed to another host name gets 403 (DNS rebinding)', async () => {
    const res = await app.request('http://rebind.evil.example:3000/api/scannedSiteList');
    assert.equal(res.status, 403);
  });

  for (const host of ['localhost:3000', '127.0.0.1:3000', '[::1]:3000']) {
    test(`a read addressed to ${host} is allowed`, async () => {
      const res = await app.request(`http://${host}/api/scannedSiteList`);
      assert.equal(res.status, 200);
    });
  }
});
