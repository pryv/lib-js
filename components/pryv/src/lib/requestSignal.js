/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */

/**
 * Timeout and cancellation for the library's HTTP requests.
 *
 * A request takes `{ signal, timeoutMs }`: `signal` is an `AbortSignal` (or a
 * list of them, e.g. a connection-wide one and a per-call one), `timeoutMs` a
 * number of milliseconds (0 or absent: no timeout). Both cover the whole
 * request, the response headers AND the body read, so a server that answers
 * the headers and then stalls is cut too.
 *
 * Built on an `AbortController` and a timer, not `AbortSignal.any()` /
 * `AbortSignal.timeout()`, so it runs on every runtime the library supports
 * and the timeout gets its own error.
 */

/**
 * Thrown when a request exceeded its `timeoutMs`.
 * `name` is `'TimeoutError'`, like the error of `AbortSignal.timeout()`, so a
 * caller can tell it from its own cancellation (the signal's reason, by
 * default a `DOMException` named `'AbortError'`).
 */
class TimeoutError extends Error {
  /**
   * @param {string} what - the request, e.g. `GET https://host/path` (no query, no token)
   * @param {number} timeoutMs
   */
  constructor (what, timeoutMs) {
    super(`Request timed out after ${timeoutMs} ms: ${what}`);
    this.name = 'TimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

/**
 * The options of one request, from defaults (a connection's or a service's
 * `options`) and the call's own: the call's `timeoutMs` wins when it is a
 * number (0 turns the timeout off; null or absent keeps the default), and
 * both signals apply (either one cancels).
 * @param {RequestOptions} [defaults]
 * @param {RequestOptions} [callOptions]
 * @returns {{ signal: Array<AbortSignal>, timeoutMs: number|null|undefined }}
 */
function mergeRequestOptions (defaults, callOptions) {
  const signal = [defaults?.signal, callOptions?.signal].flat().filter((s) => s != null);
  const timeoutMs = callOptions?.timeoutMs != null ? callOptions.timeoutMs : defaults?.timeoutMs;
  return { signal, timeoutMs };
}

/**
 * Run `fn(signal)`, which performs the fetch and reads the body, under the
 * given options. When the request is cut, the promise rejects with the abort
 * reason: a `TimeoutError` for the timeout, the caller's signal reason for a
 * cancellation, whatever error the runtime reported.
 * @template T
 * @param {{ signal?: AbortSignal|Array<AbortSignal|null|undefined>|null, timeoutMs?: number|null }|undefined} options
 * @param {string} what - describes the request in the timeout message (no token, no query)
 * @param {(signal: AbortSignal|undefined) => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function withRequestSignal (options, what, fn) {
  const signals = (Array.isArray(options?.signal) ? options.signal : [options?.signal])
    .filter((s) => s != null);
  const timeoutMs = options?.timeoutMs;
  if (timeoutMs != null && (typeof timeoutMs !== 'number' || !(timeoutMs >= 0) || !Number.isFinite(timeoutMs))) {
    throw new TypeError('timeoutMs must be a non-negative finite number, got: ' + timeoutMs);
  }
  if (signals.length === 0 && !timeoutMs) return fn(undefined);

  const controller = new AbortController();
  const unlisten = [];
  let timer = null;
  // The reason is kept here too: older browsers ignore `abort(reason)` and
  // have no `signal.reason`, and the timeout must still reject with a TimeoutError.
  let aborted = false;
  let abortReason;
  const abort = (reason) => {
    if (aborted) return;
    aborted = true;
    abortReason = reason !== undefined ? reason : abortError();
    controller.abort(abortReason);
  };
  for (const s of signals) {
    if (s.aborted) { abort(s.reason); break; }
    const onAbort = () => abort(s.reason);
    s.addEventListener('abort', onAbort, { once: true });
    unlisten.push(() => s.removeEventListener('abort', onAbort));
  }
  if (timeoutMs && !controller.signal.aborted) {
    timer = setTimeout(() => abort(new TimeoutError(what, timeoutMs)), timeoutMs);
  }
  try {
    if (aborted) throw abortReason;
    return await fn(controller.signal);
  } catch (err) {
    // Runtimes differ in what they reject with once a fetch or a body read is
    // aborted (the reason, or a generic AbortError): give the reason.
    if (aborted) throw abortReason;
    throw err;
  } finally {
    if (timer != null) clearTimeout(timer);
    for (const u of unlisten) u();
  }
}

/** An `AbortError` like the one a signal aborted without a reason carries. */
function abortError () {
  if (typeof DOMException === 'function') return new DOMException('This operation was aborted', 'AbortError');
  const err = new Error('This operation was aborted');
  err.name = 'AbortError';
  return err;
}

/**
 * `METHOD url` without query string nor credentials, for messages.
 * @param {string} method
 * @param {string|URL} url
 * @returns {string}
 */
function describeRequest (method, url) {
  try {
    const u = new URL(String(url));
    return `${method} ${u.origin}${u.pathname}`;
  } catch (e) {
    return method;
  }
}

module.exports = { TimeoutError, mergeRequestOptions, withRequestSignal, describeRequest };
