import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { listFinishedScans } from './scans.js';

const OUTPUT_LINES_KEPT = 40;
const KILL_GRACE_MS = 5000;

export class BusyError extends Error {}

// Runs one crawl-and-scan at a time as a child process and tracks its jobs in
// memory. `command` is the program and leading args; `-fp <siteName> -url <url>
// -level <level>` is appended, matching app-crawler/main.py.
export const createJobRunner = ({
  scansDir,
  command,
  env = {},
  timeoutMs = 60 * 60 * 1000,
  onOutput = () => {},
}) => {
  const jobs = new Map();
  let running = null; // { job, child, timer }

  const killTree = (child) => {
    // The child leads its own process group (detached: true), so this also
    // reaches Scrapy, the Node scanner and Chrome.
    const signal = (sig) => {
      try {
        process.kill(-child.pid, sig);
      } catch {
        // Already gone.
      }
    };
    signal('SIGTERM');
    setTimeout(() => signal('SIGKILL'), KILL_GRACE_MS).unref();
  };

  const finish = (job, fields) => {
    Object.assign(job, fields, { finishedAt: new Date().toISOString() });
    if (running?.job === job) {
      clearTimeout(running.timer);
      running = null;
    }
  };

  const start = async ({ siteName, url, level = 'aa' }) => {
    if (running) throw new BusyError(`A scan of ${running.job.siteName} is already running`);

    const job = {
      jobId: randomUUID(),
      status: 'running',
      siteName,
      url,
      level,
      startedAt: new Date().toISOString(),
    };
    jobs.set(job.jobId, job);
    // Claim the slot before the first await so two requests can't both start.
    running = { job, child: null, timer: null };

    const siteDir = path.join(scansDir, siteName);
    let before;
    try {
      before = new Set((await listFinishedScans(siteDir)) ?? []);
    } catch (err) {
      finish(job, { status: 'failed', error: `Could not read ${siteDir}: ${err.message}` });
      return job;
    }

    const [program, ...args] = command;
    const child = spawn(program, [...args, '-fp', siteName, '-url', url, '-level', level], {
      env: { ...process.env, SCANNER_HEADLESS: 'true', PYTHONUNBUFFERED: '1', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    running.child = child;

    const output = [];
    const collect = (chunk) => {
      const text = chunk.toString();
      onOutput(text, job);
      output.push(...text.split('\n').filter(Boolean));
      if (output.length > OUTPUT_LINES_KEPT) output.splice(0, output.length - OUTPUT_LINES_KEPT);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);

    let timedOut = false;
    running.timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);

    child.on('error', (err) => {
      finish(job, { status: 'failed', error: `Could not start the crawler: ${err.message}` });
    });

    child.on('close', async (code, signal) => {
      if (job.status !== 'running') return;
      if (timedOut) {
        return finish(job, { status: 'failed', error: `Scan timed out after ${Math.round(timeoutMs / 1000)}s` });
      }
      const tail = output.join('\n');
      if (code !== 0) {
        return finish(job, {
          status: 'failed',
          error: `Crawler exited with ${signal ?? `code ${code}`}${tail ? `:\n${tail}` : ''}`,
        });
      }
      const fresh = ((await listFinishedScans(siteDir)) ?? []).filter((f) => !before.has(f));
      if (fresh.length === 0) {
        return finish(job, {
          status: 'failed',
          error: `The crawl finished but no scan results were written${tail ? `:\n${tail}` : ''}`,
        });
      }
      finish(job, { status: 'done', scanFolder: fresh[fresh.length - 1] });
    });

    return job;
  };

  const get = (jobId) => jobs.get(jobId);

  // For server shutdown: stop the running scan so it doesn't outlive us.
  const stopAll = () => {
    if (!running) return;
    const { job, child } = running;
    if (child) killTree(child);
    finish(job, { status: 'failed', error: 'Server stopped while the scan was running' });
  };

  return { start, get, stopAll };
};
