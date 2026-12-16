/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */

/**
 * `@pryv/aggregate` (experimental): read events from several Pryv.io accounts
 * as one time-ordered list, with one `pryv.Connection` per account.
 *
 * Read only. Every request goes through the source's own connection: this
 * package builds no URL and no header, never reads a token, and never follows
 * a `wrong-core` answer to another host. Each item says which source it was
 * read from (`{ source, event }`), from the request that returned it, never
 * from the event's content.
 */
const { createMerge, MAX_SKIP } = require('./lib/merge');
const { createPool } = require('./lib/pool');

const DEFAULT_CONCURRENCY = 6;
/** The API's own default when neither a limit nor a time window is given. */
const DEFAULT_LIMIT = 20;
/** Page size without a global limit. */
const DEFAULT_PAGE_SIZE = 200;
/** Largest page size chosen by default from a global limit. */
const MAX_DEFAULT_PAGE_SIZE = 1000;
const ON_ERROR = ['partial', 'throw'];
const AUTH_IDS = new Set(['invalid-access-token', 'forbidden', 'invalid-credentials', 'denied-stream-access']);

/**
 * Several accounts read as one.
 */
class Aggregate {
  /**
   * @param {Array<string|Object>} sources - each an API endpoint (`https://{token}@host/...`),
   *   a `pryv.Connection`, or `{ key?, connection?, apiEndpoint? }`. The order decides ties.
   * @param {Object} [options]
   * @param {number} [options.concurrency=6] - requests in flight at once, over all sources
   * @param {'partial'|'throw'} [options.onError='partial']
   * @param {Object} [options.pryv] - the `pryv` module, where `require('pryv')` is not available
   */
  constructor (sources, options) {
    if (!Array.isArray(sources)) throw new TypeError('sources must be an array');
    options = options || {};
    const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
    if (!Number.isInteger(concurrency) || concurrency < 1) {
      throw new TypeError('options.concurrency must be a positive integer');
    }
    const onError = options.onError ?? 'partial';
    checkOnError(onError);
    Object.defineProperty(this, '_pryv', { value: options.pryv || null, enumerable: false });
    /** @type {Readonly<{ concurrency: number, onError: 'partial'|'throw' }>} */
    this.options = Object.freeze({ concurrency, onError });
    const keys = new Set();
    const list = sources.map((input, i) => {
      const source = this._toSource(input, i);
      if (keys.has(source.key)) {
        throw new Error(`source ${i}: another source has the key "${source.key}"; give each access to the same account its own \`key\``);
      }
      keys.add(source.key);
      return source;
    });
    /** @type {ReadonlyArray<{ key: string, connection: any }>} */
    this.sources = Object.freeze(list);
  }

  /**
   * `events.get` over all sources, merged in time order.
   * @param {Object|Function} [params] - `events.get` params for all sources, or
   *   `(source) => params | null` (null leaves the source out)
   * @param {Object} [options] - `limit`, `sortAscending` (function form), `pageSize`,
   *   `cursor`, `onError`, `signal`, `timeoutMs`
   * @returns {Promise<{ events: Array<{ source: string, event: Object }>, errors: Array<Object>, complete: boolean, cursor: Object|null }>}
   */
  async getEvents (params, options) {
    const run = this._eventsRun(params, options);
    const events = [];
    try {
      for (let item = await run.next(); item != null; item = await run.next()) events.push(item);
    } finally {
      run.close();
    }
    const errors = run.errors.slice();
    return { events, errors, complete: errors.length === 0, cursor: run.cursor() };
  }

  /**
   * The merge of `getEvents()` as an async iterator: pages are read as the
   * items are consumed. `errors` and `cursor()` give the state so far;
   * `break` stops further requests.
   * @param {Object|Function} [params]
   * @param {Object} [options]
   */
  eventsIterator (params, options) {
    const run = this._eventsRun(params, options);
    let done = false;
    const finish = () => {
      done = true;
      run.close();
    };
    return {
      get errors () { return run.errors; },
      cursor: () => run.cursor(),
      next: async () => {
        if (done) return { done: true, value: undefined };
        let item;
        try {
          item = await run.next();
        } catch (err) {
          finish();
          throw err;
        }
        if (item == null) {
          finish();
          return { done: true, value: undefined };
        }
        return { done: false, value: item };
      },
      return: async () => {
        finish();
        return { done: true, value: undefined };
      },
      [Symbol.asyncIterator] () { return this; }
    };
  }

  /**
   * `streams.get` on every source, returned per source (not merged).
   * @param {{ parentId?: string, state?: 'default'|'all' }} [params]
   * @param {Object} [options] - `onError`, `signal`, `timeoutMs`
   * @returns {Promise<{ streams: Array<{ source: string, streams: Object[] }>, errors: Array<Object>, complete: boolean }>}
   */
  async getStreams (params, options) {
    options = options || {};
    if (params != null && (typeof params !== 'object' || Array.isArray(params))) {
      throw new TypeError('params must be an object');
    }
    refuseAuth(params || {}, 'params');
    const mode = options.onError ?? this.options.onError;
    checkOnError(mode);
    const call = callControl(options);
    call.throwIfCallerAborted();
    const run = createPool(this.options.concurrency);
    const results = new Array(this.sources.length);
    const errors = new Array(this.sources.length);
    try {
      await Promise.all(this.sources.map((source, i) => run(async () => {
        if (call.stopped) return;
        call.throwIfCallerAborted();
        try {
          results[i] = await source.connection.apiOne('streams.get', { ...(params || {}) }, 'streams', call.requestOptions);
        } catch (err) {
          if (call.stopped) return;
          call.throwIfCallerAborted();
          if (mode === 'throw') {
            call.stop();
            throw withSource(err, source.key);
          }
          errors[i] = sourceError(source.key, err);
        }
      })));
    } finally {
      call.stop();
    }
    const errorList = errors.filter((e) => e != null);
    return {
      streams: this.sources.flatMap((s, i) => results[i] == null ? [] : [{ source: s.key, streams: results[i] }]),
      errors: errorList,
      complete: errorList.length === 0
    };
  }

  /**
   * @private
   * One merged `events.get` read: validates the call, then reads lazily.
   */
  _eventsRun (params, options) {
    options = options || {};
    const isFn = typeof params === 'function';
    if (!isFn && params != null && (typeof params !== 'object' || Array.isArray(params))) {
      throw new TypeError('params must be an object, a function or nothing');
    }
    const base = isFn ? null : { ...(params || {}) };
    if (base != null) refuseParams(base, 'params');
    const mode = options.onError ?? this.options.onError;
    checkOnError(mode);
    const sortAscending = (isFn ? options.sortAscending : (base.sortAscending ?? options.sortAscending)) === true;

    const entries = [];
    for (const source of this.sources) {
      let p;
      if (isFn) {
        p = params(source);
        if (p == null) continue;
        if (typeof p !== 'object' || Array.isArray(p)) {
          throw new TypeError(`params for source "${source.key}": expected an object or null`);
        }
        p = { ...p };
        // skip, limit and sortAscending are the aggregate's own: overwritten below
        refuseAuth(p, `params for source "${source.key}"`);
        refuseDeletions(p, `params for source "${source.key}"`);
      } else {
        p = { ...base };
      }
      delete p.skip;
      delete p.limit;
      delete p.sortAscending;
      entries.push({ source, params: p });
    }

    let limit = isFn ? options.limit : (base.limit ?? options.limit);
    if (limit == null) {
      const windowed = entries.length > 0 && entries.every((e) => e.params.fromTime != null || e.params.toTime != null);
      limit = windowed ? null : DEFAULT_LIMIT;
    } else if (!Number.isInteger(limit) || limit < 0) {
      throw new TypeError('limit must be a non-negative integer');
    }
    let pageSize = options.pageSize;
    if (pageSize == null) {
      pageSize = limit == null
        ? DEFAULT_PAGE_SIZE
        : Math.min(limit, MAX_DEFAULT_PAGE_SIZE, Math.max(20, Math.ceil(2 * limit / Math.max(1, entries.length))));
      pageSize = Math.max(1, pageSize);
    } else if (!Number.isInteger(pageSize) || pageSize < 1) {
      throw new TypeError('options.pageSize must be a positive integer');
    }
    pageSize = Math.min(pageSize, MAX_SKIP);
    const cursorIn = options.cursor == null ? null : checkCursor(options.cursor, sortAscending);

    const call = callControl(options);
    const pool = createPool(this.options.concurrency);
    const errors = [];
    const merge = createMerge({
      sources: entries.map((e) => {
        const c = cursorPosition(cursorIn, e.source.key);
        return {
          skip: c?.skip ?? 0,
          exhausted: c?.exhausted === true,
          fetchPage: (skip, pageLimit) => {
            // a page queued in the pool before the call stopped is not requested
            call.throwIfStopped();
            return e.source.connection.apiOne(
              'events.get',
              { ...e.params, sortAscending, skip, limit: pageLimit },
              'events',
              call.requestOptions
            );
          }
        };
      }),
      limit,
      pageSize,
      sortAscending,
      runAll: (fns) => Promise.all(fns.map((fn) => pool(fn))),
      onError: (index, err) => {
        if (call.stopped) return;
        call.throwIfCallerAborted();
        const key = entries[index].source.key;
        if (mode === 'throw') {
          call.stop();
          throw withSource(err, key);
        }
        errors.push(sourceError(key, err));
      }
    });
    call.onStop(() => merge.close());
    const sourceKeys = new Set(this.sources.map((s) => s.key));
    const entryKeys = new Set(entries.map((e) => e.source.key));

    return {
      errors,
      stats: merge.stats,
      async next () {
        call.throwIfCallerAborted();
        if (call.stopped) return null;
        const item = await merge.next();
        if (item == null) return null;
        return { source: entries[item.index].source.key, event: item.event };
      },
      cursor () {
        const sources = {};
        let done = true;
        // sources left out of this call (function params) keep their position
        for (const [key, pos] of Object.entries(cursorIn?.sources ?? {})) {
          if (!sourceKeys.has(key) || entryKeys.has(key)) continue;
          sources[key] = { skip: pos.skip, exhausted: pos.exhausted };
          if (!pos.exhausted) done = false;
        }
        const positions = merge.positions();
        entries.forEach((e, i) => {
          sources[e.source.key] = { skip: positions[i].skip, exhausted: positions[i].exhausted };
          if (!positions[i].exhausted) done = false;
        });
        return done ? null : { v: 1, sortAscending, sources };
      },
      close () {
        call.stop();
        merge.close();
      }
    };
  }

  /** @private */
  _toSource (input, i) {
    let key;
    let connection;
    if (typeof input === 'string') {
      connection = this._connect(input, i);
    } else if (isConnection(input)) {
      connection = input;
    } else if (input != null && typeof input === 'object' && !Array.isArray(input)) {
      if (input.connection != null && input.apiEndpoint != null) {
        throw new TypeError(`source ${i}: give \`connection\` or \`apiEndpoint\`, not both`);
      }
      if (input.connection != null) {
        if (!isConnection(input.connection)) throw new TypeError(`source ${i}: \`connection\` is not a pryv.Connection`);
        connection = input.connection;
      } else if (typeof input.apiEndpoint === 'string') {
        connection = this._connect(input.apiEndpoint, i);
      } else {
        throw new TypeError(badSourceMessage(i));
      }
      key = input.key;
      if (key != null && (typeof key !== 'string' || key === '')) {
        throw new TypeError(`source ${i}: \`key\` must be a non-empty string`);
      }
    } else {
      throw new TypeError(badSourceMessage(i));
    }
    if (key == null) key = connection.endpoint;
    if (key.includes('@')) {
      // an API endpoint with its token is not a key: keys end up in results, errors and cursors
      throw new TypeError(`source ${i}: a key must not contain "@"`);
    }
    if (key === '__proto__') throw new TypeError(`source ${i}: "__proto__" cannot be a key`);
    // not enumerable: logging or serializing the aggregate does not print the tokens
    const source = { key };
    Object.defineProperty(source, 'connection', { value: connection, enumerable: false });
    return Object.freeze(source);
  }

  /** @private */
  _connect (apiEndpoint, i) {
    const pryv = this._pryv || require('pryv');
    try {
      return new pryv.Connection(apiEndpoint);
    } catch (e) {
      // the endpoint carries a token: not in the message
      throw new TypeError(`source ${i}: not a valid API endpoint`);
    }
  }
}

/**
 * The kind of a source's failure, from the error its connection threw.
 * @param {any} error
 * @returns {{ kind: 'auth'|'wrong-core'|'network'|'timeout'|'api'|'paging-limit', id?: string, status?: number }}
 */
function classifyError (error) {
  const e = error ?? {};
  const inner = e.innerObject;
  const id = [e.id, inner?.id, inner?.error?.id].find((v) => typeof v === 'string' && v !== '');
  const status = [e.status, e.response?.status].find((v) => typeof v === 'number');
  const result = (kind, withId = true) => {
    const r = { kind };
    if (withId && id != null) r.id = id;
    if (status != null) r.status = status;
    return r;
  };
  if (e.name === 'PagingLimitError') return result('paging-limit', false);
  if (id === 'wrong-core' || status === 421) return result('wrong-core');
  if (id != null && AUTH_IDS.has(id)) return result('auth');
  if (e.name === 'TimeoutError') return result('timeout');
  if (id != null) return result('api');
  if (status === 401 || status === 403) return result('auth');
  // an AbortError here comes from a connection's own signal (the caller's abort rejects the call)
  if (['TypeError', 'SyntaxError', 'FetchError', 'AbortError'].includes(e.name)) return result('network');
  return result('api');
}

// --- helpers ---

function isConnection (c) {
  return c != null && typeof c === 'object' && typeof c.apiOne === 'function' && typeof c.endpoint === 'string';
}

function badSourceMessage (i) {
  return `source ${i}: expected an API endpoint, a pryv.Connection or { key?, connection | apiEndpoint }`;
}

function checkOnError (mode) {
  if (!ON_ERROR.includes(mode)) throw new TypeError("onError must be 'partial' or 'throw'");
}

function refuseParams (p, what) {
  if (p.skip != null && p.skip !== 0) {
    throw new TypeError(`${what}.skip is not supported: continue a read with options.cursor`);
  }
  refuseAuth(p, what);
  refuseDeletions(p, what);
}

function refuseDeletions (p, what) {
  if (p.includeDeletions != null && p.includeDeletions !== false) {
    throw new TypeError(`${what}.includeDeletions is not supported: deletions are not aggregated`);
  }
}

/** A token in the params would be sent to every account's server: refused, its value never printed. */
function refuseAuth (p, what) {
  if (hasOwn(p, 'auth')) {
    throw new TypeError(`${what}.auth is not supported: each account is read with its own access`);
  }
}

/** A source's position in a cursor, own properties only. */
function cursorPosition (cursor, key) {
  if (cursor == null || !hasOwn(cursor.sources, key)) return null;
  return cursor.sources[key];
}

function hasOwn (o, key) {
  return Object.prototype.hasOwnProperty.call(o, key);
}

function checkCursor (c, sortAscending) {
  if (c == null || typeof c !== 'object' || c.v !== 1 || typeof c.sortAscending !== 'boolean' ||
      c.sources == null || typeof c.sources !== 'object') {
    throw new TypeError('options.cursor is not a cursor returned by getEvents()');
  }
  if (c.sortAscending !== sortAscending) {
    throw new TypeError('options.cursor was made with another sortAscending than this call');
  }
  for (const [key, pos] of Object.entries(c.sources)) {
    if (pos == null || !Number.isInteger(pos.skip) || pos.skip < 0 || typeof pos.exhausted !== 'boolean') {
      throw new TypeError(`options.cursor: bad position for source "${key}"`);
    }
  }
  return c;
}

/**
 * Cancellation of one call: the caller's signal (cancels the whole call) and
 * an internal one (stops the other requests after a failure in `throw` mode,
 * or when the call ends). Both go to every request with the call's `timeoutMs`.
 */
function callControl (options) {
  const callerSignal = options.signal ?? null;
  const internal = new AbortController();
  const requestOptions = { signal: callerSignal != null ? [callerSignal, internal.signal] : [internal.signal] };
  if (options.timeoutMs != null) requestOptions.timeoutMs = options.timeoutMs;
  const control = {
    stopped: false,
    requestOptions,
    stop () {
      if (control.stopped) return;
      control.stopped = true;
      internal.abort();
    },
    /** @param {() => void} fn - called once, when the call stops */
    onStop (fn) {
      internal.signal.addEventListener('abort', fn, { once: true });
    },
    throwIfCallerAborted () {
      if (callerSignal?.aborted) {
        control.stop();
        throw callerSignal.reason ?? abortError();
      }
    },
    throwIfStopped () {
      control.throwIfCallerAborted();
      if (control.stopped) throw abortError();
    }
  };
  return control;
}

function abortError () {
  if (typeof DOMException === 'function') return new DOMException('This operation was aborted', 'AbortError');
  const err = new Error('This operation was aborted');
  err.name = 'AbortError';
  return err;
}

function withSource (err, key) {
  if (err != null && typeof err === 'object') {
    try {
      err.source = key;
    } catch (e) {
      // a frozen error: thrown as is
    }
  }
  return err;
}

function sourceError (key, err) {
  const { kind, id, status } = classifyError(err);
  const out = { source: key, kind };
  if (id != null) out.id = id;
  if (status != null) out.status = status;
  out.message = typeof err?.message === 'string' ? err.message : String(err);
  out.error = err;
  return out;
}

module.exports = { Aggregate, classifyError };
