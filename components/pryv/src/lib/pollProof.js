/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */

/**
 * Poll proof of an auth request (RFC 7636 S256, as in PKCE).
 *
 * The app keeps a random `verifier` and sends only its SHA-256
 * (`pollChallenge`) with the request. A core that understood it echoes
 * `pollChallengeMethod: 'S256'`, and then delivers the granted credentials
 * only to a poll that shows the verifier in the `Pryv-Poll-Verifier` header:
 * the request key alone (which travels in the auth page and return URLs) no
 * longer fetches them. The verifier never goes into a URL.
 *
 * Built only on Web Crypto (`globalThis.crypto`), so it runs unchanged in
 * Node >= 20 and in browsers. Where Web Crypto is not available (a page not
 * served over https or localhost), no proof is created and the request is
 * sent without one, as by an older version of this library.
 */

const PryvError = require('./PryvError');

/** Request header that carries the verifier on a poll. */
const HEADER = 'Pryv-Poll-Verifier';
/** The only challenge method. */
const METHOD = 'S256';
/** Random bytes in a verifier (43 base64url characters). */
const VERIFIER_BYTES = 32;

const textEncoder = new TextEncoder();

/** @returns {Crypto|null} */
function webCrypto () {
  const c = globalThis.crypto;
  if (c == null || c.subtle == null || typeof c.getRandomValues !== 'function') return null;
  return c;
}

/**
 * @param {Uint8Array} bytes
 * @returns {string} base64url, no padding
 */
function base64url (bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/**
 * The challenge of a verifier: base64url(SHA-256(ASCII bytes of the verifier)).
 * @param {string} verifier
 * @returns {Promise<string>}
 */
async function challengeOf (verifier) {
  const c = webCrypto();
  if (c == null) throw new PryvError('Web Crypto is not available: cannot compute a poll challenge');
  const digest = await c.subtle.digest('SHA-256', textEncoder.encode(verifier));
  return base64url(new Uint8Array(digest));
}

/**
 * A fresh proof for one auth request, or null when Web Crypto is not available
 * or fails (never throws; `challengeOf` does, for direct callers).
 * @returns {Promise<{ verifier: string, challenge: string }|null>}
 */
async function createPollProof () {
  // Any failure (a partial polyfill, a digest that rejects) means no proof:
  // the request is then sent without one, as where Web Crypto is missing.
  try {
    const c = webCrypto();
    if (c == null) return null;
    const verifier = base64url(c.getRandomValues(new Uint8Array(VERIFIER_BYTES)));
    return { verifier, challenge: await challengeOf(verifier) };
  } catch (e) {
    return null;
  }
}

/**
 * The poll request header for `verifier` (none without a verifier).
 * @param {string} [verifier]
 * @returns {Object<string, string>}
 */
function verifierHeader (verifier) {
  return typeof verifier === 'string' && verifier !== '' ? { [HEADER]: verifier } : {};
}

/**
 * Whether the core stored the challenge (the answer to the request echoes the method).
 * @param {Object} [body] - the answer to `POST <access>`
 * @returns {boolean}
 */
function echoed (body) {
  return body != null && body.pollChallengeMethod === METHOD;
}

/**
 * Whether a poll answer is an accepted request whose credentials the core
 * withheld because the poll did not show the verifier.
 * @param {Object} [body] - a poll answer
 * @returns {boolean}
 */
function isWithheld (body) {
  return body != null && body.status === 'ACCEPTED' && body.pollChallengeMethod != null && body.apiEndpoint == null;
}

/** @returns {PryvError} id `poll-verifier-required` */
function verifierRequiredError () {
  const e = new PryvError('This access request must be collected with its poll verifier: by the process that ' +
    'started it, or pass `pollVerifier`.');
  e.id = 'poll-verifier-required';
  return e;
}

/** @returns {PryvError} id `poll-url-mismatch` */
function pollUrlMismatchError () {
  const e = new PryvError('This poll URL is not the one the server issued for this access request: the poll ' +
    'verifier is sent only to that URL. Poll by the key, or by the `poll` URL the request returned.');
  e.id = 'poll-url-mismatch';
  return e;
}

module.exports = { HEADER, METHOD, createPollProof, challengeOf, verifierHeader, echoed, isWithheld, verifierRequiredError, pollUrlMismatchError };
