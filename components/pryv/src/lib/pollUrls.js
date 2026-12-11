/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */

/**
 * The poll URL the server issued for each auth request started in this
 * process, by key.
 *
 * A pending auth request lives on the core that created it, and its poll URL
 * points at that core. The service's `access` URL may reach any core of a
 * multi-core platform, so polling `access + key` can land on a core that does
 * not know the request. Polling by key therefore uses the server-issued URL
 * when this process started the request, and falls back to `access + key`
 * only for a key it never saw.
 *
 * Keys are long random server values, so one process-wide map (like the
 * hand-off cache) serves every Service.
 */

/** Most entries kept (oldest dropped first), sized for a busy Node service. */
const MAX_ENTRIES = 1000;
/** How long an entry is kept: well beyond any auth request's lifetime. */
const TTL_MS = 60 * 60 * 1000;

/**
 * key -> { pollUrl, verifier, expiresAt }, in insertion order. `verifier`:
 * the poll proof of the request (see `pollProof.js`), only when the core
 * stored its challenge; kept in this process only, never written anywhere.
 */
const pollUrls = new Map();

/** Drop expired entries (called on every remember). */
function sweep () {
  const now = Date.now();
  for (const [key, entry] of pollUrls) {
    if (now > entry.expiresAt) pollUrls.delete(key);
  }
}

/**
 * Remember the poll URL of an auth request, and its poll verifier when it has
 * one (ignored unless key and URL look valid).
 * @param {string} key
 * @param {string} pollUrl
 * @param {string} [verifier]
 */
function remember (key, pollUrl, verifier) {
  if (typeof key !== 'string' || key === '' || typeof pollUrl !== 'string' || !/^https?:\/\//.test(pollUrl)) return;
  sweep();
  pollUrls.delete(key);
  const entry = { pollUrl, expiresAt: Date.now() + TTL_MS };
  if (typeof verifier === 'string' && verifier !== '') entry.verifier = verifier;
  pollUrls.set(key, entry);
  while (pollUrls.size > MAX_ENTRIES) pollUrls.delete(pollUrls.keys().next().value);
}

/** The live entry of `key`, or null. */
function entryOf (key) {
  const entry = pollUrls.get(key);
  if (entry == null) return null;
  if (Date.now() > entry.expiresAt) {
    pollUrls.delete(key);
    return null;
  }
  return entry;
}

/**
 * The server-issued poll URL of `key`, or null when this process did not
 * start that request (or it expired).
 * @param {string} key
 * @returns {string|null}
 */
function lookup (key) {
  return entryOf(key)?.pollUrl ?? null;
}

/**
 * The poll verifier of a request this process started, by its key or by its
 * server-issued poll URL; null when unknown or when the request has none.
 * @param {string} keyOrPollUrl
 * @returns {string|null}
 */
function lookupVerifier (keyOrPollUrl) {
  if (typeof keyOrPollUrl !== 'string') return null;
  const byKey = entryOf(keyOrPollUrl);
  if (byKey != null) return byKey.verifier ?? null;
  for (const [key, entry] of pollUrls) {
    if (entry.pollUrl === keyOrPollUrl) return entryOf(key)?.verifier ?? null;
  }
  return null;
}

/**
 * The request of this process a key or poll URL refers to: by its key, by
 * its server-issued poll URL, or by any URL that carries one of the keys
 * (a poll URL pointing elsewhere, such as one read from a return address);
 * null when none.
 * @param {string} keyOrPollUrl
 * @returns {{ key: string, pollUrl: string, verifier?: string }|null}
 */
function find (keyOrPollUrl) {
  if (typeof keyOrPollUrl !== 'string' || keyOrPollUrl === '') return null;
  const byKey = entryOf(keyOrPollUrl);
  if (byKey != null) return { key: keyOrPollUrl, pollUrl: byKey.pollUrl, verifier: byKey.verifier };
  let carrier = null;
  for (const [key, entry] of pollUrls) {
    if (entry.pollUrl === keyOrPollUrl) {
      carrier = key;
      break;
    }
    if (carrier == null && keyOrPollUrl.includes(key)) carrier = key;
  }
  if (carrier == null) return null;
  const entry = entryOf(carrier);
  return entry == null ? null : { key: carrier, pollUrl: entry.pollUrl, verifier: entry.verifier };
}

/** Forget every entry. */
function clear () {
  pollUrls.clear();
}

module.exports = { remember, lookup, lookupVerifier, find, clear, MAX_ENTRIES, TTL_MS };
