import path from 'node:path';

// Site names and scan folder names become folder names on disk, so allow only
// a plain name: letters, digits, '.', '_' and '-', starting with a letter or
// digit (which rules out '.' and '..'), and nothing that could be a path.
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const SCAN_FILE = /^[A-Za-z0-9_-]{1,100}\.json$/;

export const isSafeName = (value) => typeof value === 'string' && SAFE_NAME.test(value);

export const isScanFileName = (value) => typeof value === 'string' && SCAN_FILE.test(value);

// Joins the parts onto root and returns the result only if it stays inside
// root. A second line of defence behind the name checks above.
export const resolveInside = (root, ...parts) => {
  const base = path.resolve(root);
  const target = path.resolve(base, ...parts);
  return target.startsWith(base + path.sep) ? target : null;
};
