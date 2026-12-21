import { Hono } from 'hono';
import { isSafeName, isScanFileName, resolveInside } from './names.js';
import { listSites, listFinishedScans, readJsonText, RESULTS_FILE } from './scans.js';
import { BusyError } from './jobs.js';
import { validateScanRequest, DEFAULT_LEVEL } from './validate.js';

const badRequest = (c, message) => c.json({ error: message }, 400);
const notFound = (c, message) => c.json({ error: message }, 404);
const jsonText = (c, text) => c.body(text, 200, { 'Content-Type': 'application/json' });

// The read endpoints keep the paths and query params of the old Lambdas, so
// the frontend services work unchanged.
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const DEFAULT_ORIGINS = ['http://localhost:4200', 'http://127.0.0.1:4200'];

export const createApp = ({ scansDir, jobs, allowedOrigins = DEFAULT_ORIGINS }) => {
  const app = new Hono();
  const origins = new Set(allowedOrigins);

  // This server starts processes and serves local files, so it accepts only
  // requests from this machine:
  // - The Host must be a loopback name, so a DNS-rebinding page can't reach it.
  // - A browser Origin header, if there is one, must be on the allowed list.
  // - POST bodies must be application/json, which makes browsers send a CORS
  //   preflight. This server never answers a preflight, so a page on another
  //   site can't start a scan.
  app.use('/api/*', async (c, next) => {
    if (!LOOPBACK_HOSTS.has(new URL(c.req.url).hostname)) return c.json({ error: 'Forbidden host' }, 403);
    const origin = c.req.header('origin');
    if (origin && !origins.has(origin)) return c.json({ error: 'Forbidden origin' }, 403);
    if (c.req.method === 'POST') {
      const type = (c.req.header('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (type !== 'application/json') return c.json({ error: 'Content-Type must be application/json' }, 415);
    }
    await next();
  });

  app.get('/api/scannedSiteList', async (c) => {
    const sites = await listSites(scansDir);
    return c.json({ prefixes: sites.map((prefix) => ({ prefix })) });
  });

  app.get('/api/singleSiteAllScans', async (c) => {
    const siteName = c.req.query('siteName');
    if (!isSafeName(siteName)) return badRequest(c, 'siteName is missing or not a valid name');
    const siteDir = resolveInside(scansDir, siteName);
    if (!siteDir) return badRequest(c, 'siteName is not a valid name');
    const scans = await listFinishedScans(siteDir);
    if (scans === null) return notFound(c, `No scans for ${siteName}`);
    return c.json({ siteFolders: scans.map((prefix) => ({ prefix })) });
  });

  const scanFolderFrom = (c) => {
    const siteName = c.req.query('siteName');
    const folderName = c.req.query('folderName');
    if (!isSafeName(siteName)) return { error: 'siteName is missing or not a valid name' };
    if (!isSafeName(folderName)) return { error: 'folderName is missing or not a valid name' };
    const dir = resolveInside(scansDir, siteName, folderName);
    if (!dir) return { error: 'siteName or folderName is not a valid name' };
    return { dir };
  };

  app.get('/api/scannedSingleSiteMappingS3', async (c) => {
    const { dir, error } = scanFolderFrom(c);
    if (error) return badRequest(c, error);
    const text = await readJsonText(resolveInside(dir, RESULTS_FILE));
    if (text === null) return notFound(c, 'No finished scan in that folder');
    return jsonText(c, text);
  });

  app.get('/api/singleSiteSingleScan', async (c) => {
    const { dir, error } = scanFolderFrom(c);
    if (error) return badRequest(c, error);
    const scanFile = c.req.query('scanFile');
    if (!isScanFileName(scanFile)) return badRequest(c, 'scanFile is missing or not a .json file name');
    const file = resolveInside(dir, scanFile);
    if (!file) return badRequest(c, 'scanFile is not a valid name');
    const text = await readJsonText(file);
    if (text === null) return notFound(c, `No ${scanFile} in that scan`);
    return jsonText(c, text);
  });

  if (jobs) {
    app.post('/api/scans', async (c) => {
      let body;
      try {
        body = await c.req.json();
      } catch {
        return badRequest(c, 'Body must be JSON');
      }
      const error = validateScanRequest(body);
      if (error) return badRequest(c, error);
      try {
        const job = await jobs.start({ siteName: body.siteName, url: body.url, level: body.level ?? DEFAULT_LEVEL });
        return c.json(job, 202);
      } catch (err) {
        if (err instanceof BusyError) return c.json({ error: err.message }, 409);
        throw err;
      }
    });

    app.get('/api/scans/:jobId', (c) => {
      const job = jobs.get(c.req.param('jobId'));
      return job ? c.json(job) : notFound(c, 'No such job');
    });
  }

  app.notFound((c) => notFound(c, 'Not found'));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
};
