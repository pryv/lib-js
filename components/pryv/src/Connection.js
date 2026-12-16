/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
const utils = require('./utils.js');
const jsonParser = require('./lib/json-parser');
const libGetEventStreamed = require('./lib/getEventStreamed');
const PryvError = require('./lib/PryvError');
const ERRORS = require('./lib/errorIds');
const StaleAccessIdError = require('./lib/StaleAccessIdError');
const buildSearchParams = require('./lib/buildSearchParams');
const resolveDotPath = require('./lib/resolveDotPath');
const { mergeRequestOptions, withRequestSignal, describeRequest } = require('./lib/requestSignal');

/**
 * @class Connection
 * A connection is an authenticated link to a Pryv.io account.
 *
 * @type {TokenAndEndpoint}
 *
 * @example
 * create a connection for the user 'tom' on 'pryv.me' backend with the token 'TTZycvBTiq'
 * const conn = new pryv.Connection('https://TTZycvBTiq@tom.pryv.me');
 *
 * @property {string} [token]
 * @property {string} endpoint
 * @memberof pryv
 *
 * @constructor
 * @this {Connection}
 * @param {APIEndpoint} apiEndpoint
 * @param {pryv.Service} [service] - eventually initialize Connection with a Service
 *
 * `options` (change them at any time):
 * - `chunkSize` (1000): calls per HTTP request in `api()`
 * - `timeoutMs` (0, none): cut every HTTP request of this connection (headers
 *   and body) after this many milliseconds; it rejects with an error named
 *   `TimeoutError`. Without it a server that never answers leaves the call
 *   pending until the runtime gives up (300 s on Node).
 * - `signal` (null): an `AbortSignal`; aborting it cancels every pending and
 *   later request of this connection, which reject with the signal's reason.
 * A connection created with a Service (`service.login()`, `connectFromKey()`,
 * ...) starts with the service's `timeoutMs` and `signal`.
 *
 * Most methods also take a last `{ signal, timeoutMs }` argument for that call
 * alone: its `timeoutMs` replaces the connection's (0 turns it off), and both
 * signals apply. In `api()` the timeout applies to each HTTP request (each
 * chunk of `chunkSize` calls).
 */
class Connection {
  constructor (apiEndpoint, service) {
    const { token, endpoint } = utils.extractTokenAndAPIEndpoint(apiEndpoint);
    this.token = token;
    this.endpoint = endpoint;
    this.options = {};
    this.options.chunkSize = 1000;
    /** @type {number} */
    this.options.timeoutMs = 0;
    /** @type {AbortSignal|null} */
    this.options.signal = null;
    this._deltaTime = { value: 0, weight: 0 };
    if (service && !(service instanceof Service)) {
      throw new Error('Invalid service param');
    }
    this._service = service;
    if (service?.options != null) {
      this.options.timeoutMs = service.options.timeoutMs ?? 0;
      this.options.signal = /** @type {AbortSignal|null} */ (service.options.signal ?? null);
    }
  }

  /**
   * get pryv.Service object relative to this connection
   * @readonly
   * @property {pryv.Service} service
   */
  get service () {
    if (this._service) return this._service;
    // shares this connection's options: its timeoutMs and signal apply to the service's calls
    this._service = new Service(this.endpoint + 'service/info', undefined, this.options);
    return this._service;
  }

  /**
   * Get username for this connection.
   * It's async as it's constructed from access info.
   * @returns {Promise<string>} Promise resolving to the username
   * @throws {PryvError} If the server answers access-info with an error, as
   *   `accessInfo()` does (server's error on `innerObject`)
   */
  async username () {
    // rejects as accessInfo() does when the server answers with an error
    const accessInfo = await this.accessInfo();
    // @ts-ignore - username is always a string
    return accessInfo.user.username;
  }

  /**
   * Get access info for this connection.
   *
   * Memoized per-Connection: the first successful call fetches from the
   * server and caches the result; subsequent calls return the cached copy
   * in O(1). Pass `forceRefresh: true` to invalidate the cache and fetch a
   * fresh copy from the server — used internally by `connection.socket` to
   * react to `accessUpdated` server-push events.
   *
   * Only a successful answer is cached: a failure is never cached, so the
   * next call asks the server again, and a failed refresh leaves any prior
   * cached value intact.
   *
   * @param {boolean} [forceRefresh=false] - bypass + refresh the cache
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   * @returns {Promise<AccessInfo>} Promise resolving to the access info
   * @throws {PryvError} If the server answers with an error (for example
   *   `invalid-access-token` for an unknown, expired or deleted token), as
   *   `apiOne()` does: the message names the method and the server's error id
   *   and message, the server's error is on `innerObject`.
   */
  async accessInfo (forceRefresh = false, requestOptions) {
    if (!forceRefresh && this._accessInfoCache != null) return this._accessInfoCache;
    const fresh = await this.get('access-info', null, requestOptions);
    if (fresh.error) throw apiCallError('getAccessInfo', fresh.error);
    this._accessInfoCache = fresh;
    return fresh;
  }

  /**
   * Issue a Batch call https://api.pryv.com/reference/#call-batch .
   * arrayOfAPICalls will be splited in multiple calls if the size is > `conn.options.chunkSize` .
   * Default chunksize is 1000.
   * @param {Array.<MethodCall>} arrayOfAPICalls Array of Method Calls
   * @param {Function} [progress] Return percentage of progress (0 - 100);
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` (per HTTP request) for this call
   * @returns {Promise<Array>} Promise to Array of results matching each method call in order
   */
  async api (arrayOfAPICalls, progress, requestOptions) {
    function httpHandler (batchCall) {
      return this.post('', batchCall, requestOptions);
    }
    return await this._chunkedBatchCall(
      arrayOfAPICalls,
      progress,
      httpHandler.bind(this)
    );
  }

  /**
   * Make one API call
   * @param {string} method - Method ID (e.g., 'events.get', 'streams.create')
   * @param {Object|Array} [params={}] - The params associated with this method
   * @param {string} [expectedKey] - If given, returns the value of this key or throws an error if not present
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   * @returns {Promise<Object>} Promise resolving to the API result or the value of expectedKey
   * @throws {Error} If .error is present in the response or expectedKey is missing.
   *   The message names the method and the server's error id and message; the full
   *   error (or result) is on `innerObject`. The call's params are never in the message:
   *   they can carry passwords and tokens, and error messages end up in logs and on screen.
   */
  async apiOne (method, params = {}, expectedKey, requestOptions) {
    const result = await this.api([{ method, params }], undefined, requestOptions);
    if (
      result[0] == null ||
      result[0].error ||
      (expectedKey != null && result[0][expectedKey] == null)
    ) {
      const reason = result[0] == null ? 'no result' : `"${expectedKey}" missing in result`;
      throw apiCallError(method, result[0]?.error, result, reason);
    }
    if (expectedKey != null) return result[0][expectedKey];
    return result[0];
  }

  /**
   * Revoke : Delete the accessId
   * - Do not throw error if access is already revoked, just return null;
   * @param {boolean} [throwOnFail=true] - if set to false do not throw Error on failure
   * @param {Connection} [usingConnection] - specify which connection issues the revoke, might be necessary when selfRevoke
   * @returns {Promise<Object|null>} Promise resolving to deletion result or null if already revoked/failed
   */
  async revoke (throwOnFail = true, usingConnection) {
    usingConnection = usingConnection || this;
    let accessInfo = null;
    // get accessId
    try {
      accessInfo = await this.accessInfo();
    } catch (e) {
      if (e.innerObject?.id === 'invalid-access-token') {
        return null; // Already revoked OK..
      }
      if (throwOnFail) throw e;
      return null;
    }
    // delete access
    try {
      return await usingConnection.apiOne('accesses.delete', {
        id: accessInfo.id
      });
    } catch (e) {
      if (throwOnFail) throw e;
      return null;
    }
  }

  /**
   * @private
   */
  async _chunkedBatchCall (arrayOfAPICalls, progress, callHandler) {
    if (!Array.isArray(arrayOfAPICalls)) {
      throw new Error('Connection.api() takes an array as input');
    }
    const chunkSize = this.options.chunkSize;
    if (!Number.isInteger(chunkSize) || chunkSize < 1) {
      // A zero, negative or fractional chunk size would never advance the loop.
      throw new Error('Connection options.chunkSize must be a positive integer, got: ' + chunkSize);
    }

    const res = [];
    let percent = 0;
    // `cursor < length`: an empty list, or one that is an exact multiple of
    // chunkSize, must not post a trailing empty batch.
    for (
      let cursor = 0;
      cursor < arrayOfAPICalls.length;
      cursor += chunkSize
    ) {
      const thisBatch = [];
      const cursorMax = Math.min(
        cursor + chunkSize,
        arrayOfAPICalls.length
      );
      // copy only method and params into a back call to be exuted
      for (let i = cursor; i < cursorMax; i++) {
        thisBatch.push({
          method: arrayOfAPICalls[i].method,
          params: arrayOfAPICalls[i].params
        });
      }
      const resRequest = await callHandler(thisBatch);
      // result checks: the answer rides on `innerObject`, never in the message
      // (results can hold tokens, e.g. from accesses.*)
      if (!resRequest || !Array.isArray(resRequest.results)) {
        throw new PryvError('API call result is not an Array', resRequest);
      }
      if (resRequest.results.length !== thisBatch.length) {
        throw new PryvError('API call result Array does not match request', resRequest);
      }

      // eventually call handleResult
      for (let i = 0; i < resRequest.results.length; i++) {
        if (arrayOfAPICalls[i + cursor].handleResult) {
          await arrayOfAPICalls[i + cursor].handleResult.call(
            null,
            resRequest.results[i],
            thisBatch[i] // request
          );
        }
      }
      Array.prototype.push.apply(res, resRequest.results);
      percent = Math.round((100 * res.length) / arrayOfAPICalls.length);
      if (progress) {
        progress(percent, res);
      }
    }
    return res;
  }

  /**
   * Post to API and return results
   * @param {string} path - API path
   * @param {(Array | Object)} data - Data to post
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   * @returns {Promise<Object|Object[]>} Promise to result.body
   */
  async post (path, data, requestOptions) {
    const now = getTimestamp();
    const res = await this._postFetch(path, data, requestOptions);
    throwIfWrongCore(res);
    this._handleMeta(res.body, now);
    return res.body;
  }

  /**
   * @private
   * Post object as JSON to API
   * @param {string} path - API path
   * @param {Array | Object} data - Data to post as JSON
   * @param {RequestOptions} [requestOptions]
   * @returns {Promise<{response: Response, body: Object|Object[]}>} Promise to response and body
   */
  async _postFetch (path, data, requestOptions) {
    return this._postFetchRaw(path, JSON.stringify(data), 'application/json', requestOptions);
  }

  /**
   * @private
   * Raw Post to API
   * @param {string} path - API path
   * @param {any} data - Raw data to post
   * @param {string} [contentType] - Content-Type header (optional, allows fetch to set it for FormData)
   * @param {RequestOptions} [requestOptions] - merged with this connection's options
   * @returns {Promise<{response: Response, body: Object|Object[]}>} Promise to response and body
   */
  async _postFetchRaw (path, data, contentType, requestOptions) {
    const headers = {
      ...(await this._authHeaders('POST', this.endpoint + path)),
      Accept: 'application/json'
    };
    // optional for form-data llowing fetch to
    // automatically set multipart/form-data with the correct boundary
    if (contentType) {
      headers['Content-Type'] = contentType;
    }
    const url = this.endpoint + path;
    return withRequestSignal(this._requestOptions(requestOptions), describeRequest('POST', url), async (signal) => {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: data,
        signal
      });
      const body = await response.json();
      return { response, body };
    });
  }

  /**
   * @private
   * This connection's `timeoutMs` / `signal` merged with a call's own.
   * @param {RequestOptions} [requestOptions]
   * @returns {RequestOptions}
   */
  _requestOptions (requestOptions) {
    return mergeRequestOptions(this.options, requestOptions);
  }

  /**
   * @protected
   * Authentication headers for a request. The base Connection sends the
   * bearer token as-is; {@link SignedConnection} overrides this to attach a
   * per-request DPoP (RFC 9449) proof. Async because a proof requires signing.
   * @param {string} method - HTTP method (informs the proof's `htm`)
   * @param {string} url - full request URL WITHOUT query (informs `htu`)
   * @returns {Promise<Object>} header map to merge into the request
   */
  async _authHeaders (method, url) {
    return { Authorization: this.token };
  }

  /**
   * GET from API and return results
   * @param {string} path - API path
   * @param {Object} [queryParams] - Query parameters
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   * @returns {Promise<Object|Object[]>} Promise to result.body
   */
  async get (path, queryParams, requestOptions) {
    const now = getTimestamp();
    const res = await this._getFetchRaw(path, queryParams, requestOptions);
    throwIfWrongCore(res);
    this._handleMeta(res.body, now);
    return res.body;
  }

  /**
   * @private
   * Raw GET from API
   * @param {string} path - API path
   * @param {Object} [queryParams={}] - Query parameters
   * @param {RequestOptions} [requestOptions] - merged with this connection's options
   * @returns {Promise<{response: Response, body: Object|Object[]}>} Promise to response and body
   */
  async _getFetchRaw (path, queryParams = {}, requestOptions) {
    path = path || '';
    let queryStr = '';
    if (queryParams && Object.keys(queryParams).length > 0) {
      queryStr = '?' + buildSearchParams(queryParams);
    }
    const headers = {
      ...(await this._authHeaders('GET', this.endpoint + path)),
      Accept: 'application/json'
    };
    const url = this.endpoint + path;
    return withRequestSignal(this._requestOptions(requestOptions), describeRequest('GET', url), async (signal) => {
      const response = await fetch(url + queryStr, { headers, signal });
      const body = await response.json();
      return { response, body };
    });
  }

  /**
   * Add data points to an HF (High Frequency) series event (flatJSON format)
   * @param {string} eventId - The HF event ID
   * @param {string[]} fields - Array of field names for the series
   * @param {Array<Array<number|string>>} points - Array of data points, each point is an array of values
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   * @returns {Promise<HFSeriesAddResult>} Promise resolving to status response
   * @see https://api.pryv.com/reference/#add-hf-series-data-points
   */
  async addPointsToHFEvent (eventId, fields, points, requestOptions) {
    const res = await this.post('events/' + eventId + '/series', {
      format: 'flatJSON',
      fields,
      points
    }, requestOptions);
    if (res.status !== 'ok') {
      throw new Error('Failed loading serie: ' + JSON.stringify(res.status));
    }
    return res;
  }

  /**
   * Streamed get Event.
   * @see https://api.pryv.com/reference/#get-events
   * @param {Object} queryParams See `events.get` parameters
   * @param {Function} forEachEvent Function taking one event as parameter. Will be called for each event.
   *   May be async: the returned promise resolves once every callback's promise has settled, and rejects if one rejects.
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call; the timeout covers the
   *   whole stream, so set one that fits the expected volume (or 0 to turn the connection's off for this call)
   * @returns {Promise<Object>} Promise to result.body transformed with `eventsCount: {count}` replacing `events: [...]`
   */
  async getEventsStreamed (queryParams, forEachEvent, requestOptions) {
    // An async callback (e.g. one that decrypts each event) returns a promise:
    // wait until all of them have settled, so every event is handled when this
    // resolves, then reject with the first failure if any. Only a counter is
    // kept, not the promises, so a long stream does not retain them.
    let inFlight = 0;
    let firstError = null;
    let onIdle = null;
    const onEvent = (event) => {
      const result = forEachEvent(event);
      if (result != null && typeof result.then === 'function') {
        inFlight++;
        Promise.resolve(result)
          .catch((err) => { if (firstError == null) firstError = err; })
          .finally(() => { if (--inFlight === 0 && onIdle != null) onIdle(); });
      }
    };
    const myParser = jsonParser(onEvent, queryParams.includeDeletions);
    const res = await libGetEventStreamed(this, queryParams, myParser, this._requestOptions(requestOptions));
    const now = getTimestamp();
    if (inFlight > 0) await new Promise((resolve) => { onIdle = resolve; });
    if (firstError != null) throw firstError;
    this._handleMeta(res.body, now);
    return res.body;
  }

  /**
   * Get the latest event per value for a content path — typical form-prefill
   * lookup ("latest assertion per code"). Queries `events.get` with a
   * `content` condition `{ path, in: values }` (server must support content
   * queries — see `Service.supportsContentQueries()`), pages through the
   * time-descending result and keeps the first (= latest) event per value.
   * Handles paging internally, so the result is correct regardless of the
   * default `events.get` page size.
   * @param {string} path - dot-path into `content` (or `$` for the root value)
   * @param {Array<string|number|boolean>} values - values to look up (one Map entry max per value)
   * @param {Object} [baseQuery] - additional `events.get` params (e.g. `streams`, `types`, `fromTime`); passed through
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for each page request
   * @returns {Promise<Map<string|number|boolean, Object>>} value → latest matching event; values with no match are absent
   */
  async getLatestByContent (path, values, baseQuery = {}, requestOptions) {
    const PAGE_LIMIT = 1000;
    const lookup = new Set(values);
    const found = new Map();
    const condition = { path, in: [...lookup] };
    const content = (baseQuery.content || []).concat([condition]);
    let skip = 0;
    while (found.size < lookup.size) {
      const params = Object.assign({}, baseQuery, {
        content,
        sortAscending: false,
        skip,
        limit: PAGE_LIMIT
      });
      const events = await this.apiOne('events.get', params, 'events', requestOptions);
      for (const event of events) {
        const value = resolveDotPath(event.content, path);
        if (lookup.has(value) && !found.has(value)) found.set(value, event);
      }
      if (events.length < PAGE_LIMIT) break;
      skip += events.length;
    }
    return found;
  }

  /**
   * Create an event with attached file
   * NODE.jS ONLY
   * @param {PryvEvent} event
   * @param {string} filePath
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   */
  async createEventWithFile (event, filePath, requestOptions) {
    const fs = require('fs');
    const path = require('path');

    // browser bundles map fs and path to empty modules (package.json "browser" field)
    if (typeof fs?.openAsBlob !== 'function' || typeof path?.basename !== 'function') {
      throw new Error('createEventWithFile is only available in Node.js. Use createEventWithFormData in browser.');
    }

    const fileName = path.basename(filePath);
    const mimeType = getMimeType(path.extname(filePath));
    const fileBlob = await fs.openAsBlob(filePath, { type: mimeType });

    const formData = new FormData();
    formData.append('event', JSON.stringify(event));
    formData.append('file', fileBlob, fileName);

    return this._postEventFormData(formData, requestOptions);
  }

  /**
   * Create an event from a Buffer
   * @param {Object} event
   * @param {Buffer|Blob} bufferData - Buffer for node, Blob for browser
   * @param {string} filename
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   */
  async createEventWithFileFromBuffer (event, bufferData, filename, requestOptions) {
    const mimeType = getMimeType(getExtname(filename));
    const fileBlob = bufferData instanceof Blob
      ? bufferData
      // @ts-ignore - Buffer is valid for Blob in Node.js
      : new Blob([bufferData], { type: mimeType });

    const formData = new FormData();
    formData.append('file', fileBlob, filename);
    const body = await this.createEventWithFormData(event, formData, requestOptions);
    return body;
  }

  /**
   * Create an event with attached formData
   * !! BROWSER ONLY
   * @param {PryvEvent} event
   * @param {FormData} formData https://developer.mozilla.org/en-US/docs/Web/API/FormData/FormData
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs` for this call
   */
  async createEventWithFormData (event, formData, requestOptions) {
    formData.append('event', JSON.stringify(event));
    return this._postEventFormData(formData, requestOptions);
  }

  /**
   * @private
   * Post a multipart event creation and refine `deltaTime` from the
   * response's `meta`, like every other API call. Shared by the three
   * attachment upload methods.
   * @param {FormData} formData - carries the `event` field and the file(s)
   * @param {RequestOptions} [requestOptions]
   * @returns {Promise<Object>} the response body
   */
  async _postEventFormData (formData, requestOptions) {
    const now = getTimestamp();
    const res = await this._postFetchRaw('events', formData, undefined, requestOptions);
    throwIfWrongCore(res);
    this._handleMeta(res.body, now);
    return res.body;
  }

  /**
   * Difference in seconds between the Pryv.io API and local time
   * deltaTime is refined at each (non-raw) API call
   * @readonly
   * @property {number} deltaTime
   */
  get deltaTime () {
    return this._deltaTime.value;
  }

  /**
   * API endpoint of this connection (includes token if present)
   * @readonly
   * @property {APIEndpoint} apiEndpoint
   */
  get apiEndpoint () {
    return utils.buildAPIEndpoint(this);
  }

  /**
   * Update an access by composite id (Pryv.io ≥ 2.0.0-pre.X). Wraps
   * `accesses.update` and translates the 409 `stale-resource` response
   * into a typed `StaleAccessIdError` so callers can `instanceof`-test
   * and refetch + retry without re-parsing the inner error.
   *
   * Pass `id` as the wire-format reference returned by the server — bare
   * cuid on a never-updated access, composite `<base>:<serial>` otherwise.
   * `changes` is the body of mutable fields (name, deviceName, permissions,
   * expireAfter, expires:null, clientData).
   *
   * @param {string} id
   * @param {Object} changes
   * @returns {Promise<Object>} the updated access (with new composite id)
   * @throws {StaleAccessIdError} if the server reports the id is stale
   */
  async updateAccess (id, changes) {
    try {
      return await this.apiOne('accesses.update', { id, update: changes }, 'access');
    } catch (e) {
      if (e && e.innerObject && e.innerObject.id === 'stale-resource') {
        throw new StaleAccessIdError(e.message, e.innerObject.data || {});
      }
      throw e;
    }
  }

  /**
   * Fetch an access by composite id including its full version history
   * (oldest first). Server: `accesses.getOne ?includeHistory=true`.
   *
   * Useful for audit views. Pass the composite `<base>:<serial>` to
   * inspect a specific past version (the result's `current` field then
   * points at the live head's composite id).
   *
   * @param {string} id
   * @returns {Promise<{ access: Object, current?: string, history?: Object[] }>}
   */
  async getAccessWithHistory (id) {
    return await this.apiOne('accesses.getOne', { id, includeHistory: true });
  }

  // private method that handle meta data parsing
  _handleMeta (res, requestLocalTimestamp) {
    if (!res.meta) throw new Error('Cannot find .meta in response.');
    if (!res.meta.serverTime) { throw new Error('Cannot find .meta.serverTime in response.'); }

    // update deltaTime and weight it
    this._deltaTime.value =
      (this._deltaTime.value * this._deltaTime.weight +
        res.meta.serverTime -
        requestLocalTimestamp) /
      ++this._deltaTime.weight;
  }
}

module.exports = Connection;

function getTimestamp () {
  return Date.now() / 1000;
}

/**
 * A core that does not hold the account answers `421` `wrong-core` (with the
 * home core's `coreUrl` when it knows it) and no `meta`: throw it as a
 * `PryvError` (`id`, `status`, `response.body.error.coreUrl`) rather than as a
 * missing `meta`. Not followed: re-homing is `Service.apiEndpointFor()`'s job.
 * @param {{ response: Response, body: any }} res
 */
function throwIfWrongCore (res) {
  if (res.response?.status === 421 && res.body?.error?.id === ERRORS.WRONG_CORE) {
    throw PryvError.fromApiResponse(res.response, res.body);
  }
}

/**
 * The error thrown for a failed API call. The message names the method and the
 * server's error id and message (or `reason` when there is no error answer);
 * the server's error, or else the whole answer, is on `innerObject`. The call's
 * params are never in the message: they can carry passwords and tokens.
 * @param {string} method - API method id
 * @param {Object} [error] - the server's error answer, if any
 * @param {any} [answer] - the whole answer, kept when there is no error answer
 * @param {string} [reason] - why the call failed when there is no error answer
 * @returns {PryvError}
 */
function apiCallError (method, error, answer, reason) {
  if (error) {
    reason = [error.id, error.message].filter((v) => v != null && v !== '').join(': ') || 'error answer';
  }
  return new PryvError(`Error for api method: "${method}" >> ${reason}`, error || answer);
}

const MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
  '.tar': 'application/x-tar',
  '.txt': 'text/plain',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.avi': 'video/x-msvideo',
  '.mov': 'video/quicktime'
};

function getMimeType (ext) {
  return MIME_TYPES[ext.toLowerCase()] || 'application/octet-stream';
}

function getExtname (filename) {
  const lastDot = filename.lastIndexOf('.');
  return lastDot >= 0 ? filename.slice(lastDot) : '';
}

// service is require "after" to allow circular require
const Service = require('./Service');

/**
 * API Method call, for batch call https://api.pryv.com/reference/#call-batch
 * @typedef {Object} MethodCall
 * @property {string} method - The method id
 * @property {(Object|Array)}  params - The call parameters as required by the method.
 * @property {(Function|Promise)} [handleResult] - Will be called with the result corresponding to this specific call.
 */
