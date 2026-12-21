import fs from 'node:fs/promises';
import path from 'node:path';

const RESULTS_FILE = 'results.json';

const listDirs = async (dir) => {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw err;
  }
};

const exists = async (file) => {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
};

// A scan is finished once the scanner has written its results.json summary.
// Folders without one are still running, or the scan failed.
export const listFinishedScans = async (siteDir) => {
  const folders = await listDirs(siteDir);
  if (folders === null) return null;
  const finished = [];
  for (const folder of folders) {
    if (await exists(path.join(siteDir, folder, RESULTS_FILE))) finished.push(folder);
  }
  return finished;
};

// Sites with at least one finished scan. Sites in the old flat layout
// (scan_N.json straight under the site folder) have none, so they are left out.
export const listSites = async (scansDir) => {
  const sites = (await listDirs(scansDir)) ?? [];
  const withScans = [];
  for (const site of sites) {
    const scans = await listFinishedScans(path.join(scansDir, site));
    if (scans.length > 0) withScans.push(site);
  }
  return withScans;
};

// Returns the file's text, or null if it does not exist.
export const readJsonText = async (file) => {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR' || err.code === 'EISDIR') return null;
    throw err;
  }
};

export { RESULTS_FILE };
