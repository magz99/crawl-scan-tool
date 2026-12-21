import { isSafeName } from './names.js';

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
export const LEVELS = ['a', 'aa', 'aaa'];
export const DEFAULT_LEVEL = 'aa';

// Returns an error message, or null if the scan request is valid.
export const validateScanRequest = (body) => {
  if (body === null || typeof body !== 'object') return 'Body must be a JSON object';
  const { siteName, url, level } = body;
  if (!isSafeName(siteName)) {
    return 'siteName is required: letters, digits, ".", "_" and "-" only, starting with a letter or digit';
  }
  if (typeof url !== 'string' || url === '') return 'url is required';
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return 'url is not a valid URL';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'url must start with http:// or https://';
  // The crawler's allow_domains check needs a dotted domain name.
  // Private and internal hosts are allowed on purpose: scanning an intranet or
  // staging site is a normal use, and the request guard in app.js only lets
  // callers on this machine submit a url.
  const host = parsed.hostname;
  if (!host.includes('.') || IPV4.test(host) || host.startsWith('[')) {
    return 'url must use a domain name such as example.com; localhost and IP addresses cannot be crawled';
  }
  if (level !== undefined && !LEVELS.includes(level)) return `level must be one of ${LEVELS.join(', ')}`;
  return null;
};
