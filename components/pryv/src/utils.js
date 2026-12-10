/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
const regexSchemaAndPath = /(.+):\/\/(.+)/gm;
// http(s), `://`, then the authority (up to the first `/`, `?` or `#`) and
// the rest. Read the way `new URL()` reads the same string (checked below).
const regexSchemeAuthorityRest = /^(https?):\/\/([^/?#]*)(.*)$/is;
// A token: letters, digits and the URL user-part characters that need no
// encoding and end nothing (no `:`, `@`, `/`, `?`, `#`, `%`, backslash).
const regexToken = /^[A-Za-z0-9._~!$&'()*+,;=-]+$/;
// A host: a name (ASCII; `_` as container names use) or an IPv4 address, or
// an IPv6 address in brackets, with an optional port.
const regexHost = /^(?:\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9_](?:[A-Za-z0-9_.-]*[A-Za-z0-9_])?\.?)(?::[0-9]{1,5})?$/;
// A path: `/` and the characters a URL path holds without ending or
// changing it (no `@`, `?`, `#`, backslash, white space).
const regexPath = /^(?:\/[A-Za-z0-9._~!$&'()*+,;=:%/-]*)?$/;
// A username placed in an endpoint (Pryv usernames: letters, digits, `-`).
const regexUsername = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const buildSearchParams = require('./lib/buildSearchParams');
const { withRequestSignal, describeRequest } = require('./lib/requestSignal');

/**
 * Utilities to access Pryv API.
 * @memberof pryv
 * @namespace pryv.utils
 */
const utils = module.exports = {
  /**
   * Perform a GET request and parse JSON response
   * @param {string} url - URL to fetch
   * @param {Object} [queryParams={}] - Query parameters to append
   * @param {Object} [headers={}] - Additional headers
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs`
   * @returns {Promise<{response: Response, body: Object}>} Promise resolving to response and parsed body
   */
  async fetchGet (url, queryParams = {}, headers = {}, requestOptions) {
    let queryStr = '';
    if (queryParams && Object.keys(queryParams).length > 0) {
      queryStr = '?' + buildSearchParams(queryParams);
    }
    const myHeaders = Object.assign({ Accept: 'application/json' }, headers);
    return withRequestSignal(requestOptions, describeRequest('GET', url), async (signal) => {
      const response = await fetch(url + queryStr, { headers: myHeaders, signal });
      const body = await response.json();
      return { response, body };
    });
  },

  /**
   * Perform a GET request and return text response
   * @param {string} url - URL to fetch
   * @param {Object} [headers={}] - Additional headers
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs`
   * @returns {Promise<{response: Response, text: string}>} Promise resolving to response and text body
   */
  async fetchGetText (url, headers = {}, requestOptions) {
    const myHeaders = Object.assign({ Accept: 'text/html' }, headers);
    return withRequestSignal(requestOptions, describeRequest('GET', url), async (signal) => {
      const response = await fetch(url, { headers: myHeaders, signal });
      const text = await response.text();
      return { response, text };
    });
  },

  /**
   * Perform a POST request with JSON data
   * @param {string} url - URL to post to
   * @param {Object} [data] - Data to send as JSON
   * @param {Object} [headers={}] - Additional headers
   * @param {RequestOptions} [requestOptions] - `signal` and / or `timeoutMs`
   * @returns {Promise<{response: Response, body: Object}>} Promise resolving to response and parsed body
   */
  async fetchPost (url, data, headers = {}, requestOptions) {
    const myHeaders = Object.assign({
      Accept: 'application/json',
      'Content-Type': 'application/json'
    }, headers);
    return withRequestSignal(requestOptions, describeRequest('POST', url), async (signal) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: myHeaders,
        body: JSON.stringify(data),
        signal
      });
      const body = await response.json();
      return { response, body };
    });
  },

  /**
   * Returns true is run in a browser
   * @memberof pryv.utils
   * @returns {boolean}
   */
  isBrowser: function () {
    return typeof window !== 'undefined' && typeof document !== 'undefined';
  },

  /**
   * From a APIEndpoint URL, return an object (TokenAndAPI) with two properties.
   * The endpoint is read the way `new URL()` reads it: `http` or `https`, the
   * token as the authority's user part, a host, an optional port and a path.
   * @memberof pryv.utils
   * @param {APIEndpoint} apiEndpoint
   * @returns {TokenAndEndpoint}
   * @throws {Error} `Cannot find endpoint, invalid URL format` when it is not such a URL;
   *   `Invalid apiEndpoint: ambiguous URL` when other URL parsers could read another host
   *   or token in it (an `@` after the authority, more than one `@`, a query or fragment,
   *   a backslash, white space, characters outside those of a token, host or path).
   */
  extractTokenAndAPIEndpoint: function (apiEndpoint) {
    if (typeof apiEndpoint !== 'string') {
      throw new Error('Cannot find endpoint, invalid URL format');
    }
    const res = regexSchemeAuthorityRest.exec(apiEndpoint);
    if (res === null || res[2] === '') {
      throw new Error('Cannot find endpoint, invalid URL format');
    }
    const [, scheme, authority, rest] = res;
    const ambiguous = () => new Error('Invalid apiEndpoint: ambiguous URL');
    // Everything is checked against a positive grammar, so `new URL()` and any
    // other parser find the same token and host: an endpoint that could be
    // read with another host would send the token, and the calls, to a host
    // other than the one a caller checked.
    const at = authority.indexOf('@');
    if (at !== authority.lastIndexOf('@')) throw ambiguous();
    const token = at === -1 ? null : authority.slice(0, at);
    const host = at === -1 ? authority : authority.slice(at + 1);
    if (token === '' || host === '') {
      throw new Error('Cannot find endpoint, invalid URL format');
    }
    if ((token !== null && !regexToken.test(token)) || !regexHost.test(host) || !regexPath.test(rest)) {
      throw ambiguous();
    }
    let endpoint = scheme + '://' + host + rest;
    // The same host as `new URL()` finds, which must parse it.
    let parsed;
    try {
      parsed = new URL(apiEndpoint);
    } catch (_e) {
      throw ambiguous();
    }
    if (parsed.host === '' || parsed.host !== new URL(endpoint).host) throw ambiguous();
    // add a trailing '/' to end point if missing
    if (!endpoint.endsWith('/')) {
      endpoint += '/';
    }
    return { endpoint, token };
  },

  /**
   * Get a APIEndpoint URL from a TokenAndAPI object
   * @memberof pryv.utils
   * @param {TokenAndEndpoint} tokenAndAPI
   * @returns {APIEndpoint}
   */
  buildAPIEndpoint: function (tokenAndAPI) {
    if (tokenAndAPI.token && !regexToken.test(tokenAndAPI.token)) {
      throw new Error('Invalid token: it cannot be placed in an apiEndpoint');
    }
    const built = utils._buildAPIEndpoint(tokenAndAPI);
    // What is built reads back as the same endpoint and token.
    const back = utils.extractTokenAndAPIEndpoint(built);
    if ((back.token ?? null) !== (tokenAndAPI.token ? String(tokenAndAPI.token) : null)) {
      throw new Error('Invalid apiEndpoint: ambiguous URL');
    }
    return built;
  },

  /** @private `buildAPIEndpoint` without its checks. */
  _buildAPIEndpoint: function (tokenAndAPI) {
    if (!tokenAndAPI.token) {
      let res = tokenAndAPI.endpoint + '';
      if (!tokenAndAPI.endpoint.endsWith('/')) {
        res += '/';
      }
      return res;
    }
    regexSchemaAndPath.lastIndex = 0;
    const res = regexSchemaAndPath.exec(tokenAndAPI.endpoint);
    // add a trailing '/' to end point if missing
    if (!res[2].endsWith('/')) {
      res[2] += '/';
    }
    return res[1] + '://' + tokenAndAPI.token + '@' + res[2];
  },

  /**
   * Decompose a Pryv apiEndpoint into `{ token, username, host }` using
   * the platform's `service.info.api` URL template to invert whichever
   * username placement the platform uses (subdomain vs path-style).
   *
   * Pryv apiEndpoints follow one of two URL shapes (the difference is
   * platform-defined, encoded in `service.info.api`):
   *
   *   subdomain  template `https://{username}.<domain>/`
   *              endpoint `https://<token>@<username>.<domain>/`
   *   path-style template `https://<host>/{username}/`
   *              endpoint `https://<token>@<host>/<username>/`
   *
   * Returns the **canonical platform host** (no `<username>.` subdomain
   * prefix in subdomain mode) — the identity cross-account features
   * (e.g. CMC counterparty slugs) key on, regardless of which user the
   * endpoint belongs to.
   *
   * `token` and `username` are null when the endpoint carries no token /
   * when the endpoint shape doesn't match the template; `host` is
   * best-effort in that case.
   *
   * @memberof pryv.utils
   * @param {APIEndpoint} apiEndpoint  e.g. 'https://t0k3n@alice.pryv.me/'
   * @param {string} serviceInfoApi    e.g. 'https://{username}.pryv.me/'
   *                                   from /service/info → field `api`.
   * @returns {DecomposedAPIEndpoint}
   *
   * @example
   *   const conn = new pryv.Connection(apiEndpoint);
   *   const info = await conn.service.info();
   *   const me = pryv.utils.decomposeAPIEndpoint(apiEndpoint, info.api);
   *   // → { token: 't0k3n', username: 'alice', host: 'pryv.me' }
   */
  decomposeAPIEndpoint: function (apiEndpoint, serviceInfoApi) {
    const { token, endpoint } = utils.extractTokenAndAPIEndpoint(apiEndpoint);
    const tplIdx = serviceInfoApi.indexOf('{username}');
    if (tplIdx < 0) {
      // Template doesn't carry {username} — operator-defined, can't decompose.
      let host = '';
      try { host = new URL(endpoint).host; } catch (_e) {}
      return { token, username: null, host };
    }
    const tplPrefix = serviceInfoApi.slice(0, tplIdx);
    const tplSuffix = serviceInfoApi.slice(tplIdx + '{username}'.length);
    if (!endpoint.startsWith(tplPrefix) || !endpoint.endsWith(tplSuffix)) {
      let host = '';
      try { host = new URL(endpoint).host; } catch (_e) {}
      return { token, username: null, host };
    }
    const username = endpoint.slice(tplPrefix.length, endpoint.length - tplSuffix.length);
    // A "username" holding a dot, a slash or a port is another host or path
    // that happens to start and end like the template: not this platform's.
    if (!regexUsername.test(username)) {
      let host = '';
      try { host = new URL(endpoint).host; } catch (_e) {}
      return { token, username: null, host };
    }
    // Disambiguate by where {username} sits in the template:
    //   - subdomain  → prefix ends with `://` (username right after scheme)
    //   - path-style → prefix has more after `://` (host already in prefix)
    const isSubdomainTemplate = /:\/\/$/.test(tplPrefix);
    let host;
    if (isSubdomainTemplate) {
      // tplSuffix starts with the domain (e.g. '.pryv.me/')
      host = tplSuffix.replace(/^\.+/, '').replace(/\/+$/, '');
    } else {
      // path-style — host is in the prefix's URL
      try {
        host = new URL(tplPrefix).host;
      } catch (_e) {
        host = '';
      }
    }
    return { token, username, host };
  },

  /**
   * Check if the browser is running on a mobile device or tablet
   * @memberof pryv.utils
   * @param {string|Navigator} [navigator] - Navigator object or user agent string (for testing)
   * @returns {boolean} True if mobile or tablet
   */
  browserIsMobileOrTablet: function (navigator) {
    if (navigator == null) {
      return false;
    }
    let check = false;
    // @ts-ignore - navigator is Navigator when not null
    // eslint-disable-next-line no-useless-escape
    (function (a) { if (/(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows ce|xda|xiino|android|ipad|playbook|silk/i.test(a) || /1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|oo|s\-)|ai(ko|rn)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|\-m|r |s )|avan|be(ck|ll|nq)|bi(lb|rd)|bl(ac|az)|br(e|v)w|bumb|bw\-(n|u)|c55\/|capi|ccwa|cdm\-|cell|chtm|cldc|cmd\-|co(mp|nd)|craw|da(it|ll|ng)|dbte|dc\-s|devi|dica|dmob|do(c|p)o|ds(12|\-d)|el(49|ai)|em(l2|ul)|er(ic|k0)|esl8|ez([4-7]0|os|wa|ze)|fetc|fly(\-|_)|g1 u|g560|gene|gf\-5|g\-mo|go(\.w|od)|gr(ad|un)|haie|hcit|hd\-(m|p|t)|hei\-|hi(pt|ta)|hp( i|ip)|hs\-c|ht(c(\-| |_|a|g|p|s|t)|tp)|hu(aw|tc)|i\-(20|go|ma)|i230|iac( |\-|\/)|ibro|idea|ig01|ikom|im1k|inno|ipaq|iris|ja(t|v)a|jbro|jemu|jigs|kddi|keji|kgt( |\/)|klon|kpt |kwc\-|kyo(c|k)|le(no|xi)|lg( g|\/(k|l|u)|50|54|\-[a-w])|libw|lynx|m1\-w|m3ga|m50\/|ma(te|ui|xo)|mc(01|21|ca)|m\-cr|me(rc|ri)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|do|t(\-| |o|v)|zz)|mt(50|p1|v )|mwbp|mywa|n10[0-2]|n20[2-3]|n30(0|2)|n50(0|2|5)|n7(0(0|1)|10)|ne((c|m)\-|on|tf|wf|wg|wt)|nok(6|i)|nzph|o2im|op(ti|wv)|oran|owg1|p800|pan(a|d|t)|pdxg|pg(13|\-([1-8]|c))|phil|pire|pl(ay|uc)|pn\-2|po(ck|rt|se)|prox|psio|pt\-g|qa\-a|qc(07|12|21|32|60|\-[2-7]|i\-)|qtek|r380|r600|raks|rim9|ro(ve|zo)|s55\/|sa(ge|ma|mm|ms|ny|va)|sc(01|h\-|oo|p\-)|sdk\/|se(c(\-|0|1)|47|mc|nd|ri)|sgh\-|shar|sie(\-|m)|sk\-0|sl(45|id)|sm(al|ar|b3|it|t5)|so(ft|ny)|sp(01|h\-|v\-|v )|sy(01|mb)|t2(18|50)|t6(00|10|18)|ta(gt|lk)|tcl\-|tdg\-|tel(i|m)|tim\-|t\-mo|to(pl|sh)|ts(70|m\-|m3|m5)|tx\-9|up(\.b|g1|si)|utst|v400|v750|veri|vi(rg|te)|vk(40|5[0-3]|\-v)|vm40|voda|vulc|vx(52|53|60|61|70|80|81|83|85|98)|w3c(\-| )|webc|whit|wi(g |nc|nw)|wmlb|wonu|x700|yas\-|your|zeto|zte\-/i.test(a.substr(0, 4))) check = true; })(navigator.userAgent || navigator.vendor || navigator.opera);
    return check;
  },

  /**
   * Remove the one-shot Pryv auth-completion query parameters from a URL,
   * keeping any long-lived `pryv*` params intact.
   *
   * Both casings are stripped:
   *   - Modern lowercase: `pryvKey`, `pryvPoll`
   *   - Legacy capital-Y: `prYv<anything>` (anything starting with `prYv`)
   *
   * `pryv*` params that are NOT in the modern allowlist (e.g.
   * `pryvServiceInfoUrl`, `pryvApiEndpoint`) are intentionally preserved —
   * they are not one-shot.
   *
   * @memberof pryv.utils
   * @param {string} url - URL to clean
   * @returns {string} URL without the one-shot auth-completion params
   */
  cleanURLFromPrYvParams: function (url) {
    // Legacy form: kept for back-compat with apps still emitting
    // `prYv<anything>=...` (notably app-web-user-account's close_or_redirect).
    const LEGACY = /[?#&]+prYv([^=&]+)=([^&]*)/g;
    // Modern form: an explicit allowlist of one-shot params so we never
    // wipe long-lived camelCase `pryv*` params by accident.
    const MODERN = /[?#&]+(pryvKey|pryvPoll)=([^&]*)/g;
    return url.replace(LEGACY, '').replace(MODERN, '');
  },

  /**
   * Parse a wire-format access reference into `{ base, serial }`
   * (Pryv.io ≥ 2.0.0-pre.X). Accepts both bare cuid (`"abc123"` →
   * `{ base: 'abc123', serial: null }`) and composite (`"abc123:3"` →
   * `{ base: 'abc123', serial: 3 }`). Throws on malformed input.
   * Apply this to `access.id`, `access.createdBy`,
   * `access.modifiedBy`, and `streamIds` entries of the form
   * `access-<base>:<serial>` from audit events.
   * @memberof pryv.utils
   * @param {string} ref - Access reference string
   * @returns {{ base: string, serial: number | null }}
   */
  parseAccessRef: function (ref) {
    if (typeof ref !== 'string' || ref.length === 0) {
      throw new Error('parseAccessRef: expected a non-empty string, got ' + JSON.stringify(ref));
    }
    const colonIdx = ref.indexOf(':');
    if (colonIdx === -1) return { base: ref, serial: null };
    const base = ref.slice(0, colonIdx);
    const tail = ref.slice(colonIdx + 1);
    if (base.length === 0) {
      throw new Error('parseAccessRef: empty base in ' + JSON.stringify(ref));
    }
    const serial = Number(tail);
    if (!Number.isInteger(serial) || serial < 1) {
      throw new Error('parseAccessRef: serial must be a positive integer, got ' + JSON.stringify(tail));
    }
    return { base, serial };
  },

  /**
   * Render an `{ base, serial }` pair back to the wire format. Bare
   * cuid when serial is null/undefined; `<base>:<serial>` otherwise.
   * Mostly used to construct the composite id when calling
   * `connection.api()` for `accesses.update` / `accesses.delete`.
   * @memberof pryv.utils
   * @param {{ base: string, serial?: number | null }} ref
   * @returns {string}
   */
  serializeAccessRef: function (ref) {
    if (ref == null || typeof ref.base !== 'string' || ref.base.length === 0) {
      throw new Error('serializeAccessRef: ref.base must be a non-empty string');
    }
    if (ref.serial == null) return ref.base;
    if (!Number.isInteger(ref.serial) || ref.serial < 1) {
      throw new Error('serializeAccessRef: serial must be a positive integer, got ' + JSON.stringify(ref.serial));
    }
    return ref.base + ':' + ref.serial;
  },

  /**
   * Whether a value is an http(s) URL: the only kind ever navigated to or
   * opened, and loaded from the sign-in button HTML of a service.
   * @memberof pryv.utils
   * @private
   * @param {*} value
   * @param {string} [base] - base URL, for a relative value (default: the page)
   * @returns {boolean}
   */
  isHttpUrl: function (value, base = globalThis.location?.href) {
    if (typeof value !== 'string' || value === '') return false;
    try {
      return ['http:', 'https:'].includes(new URL(value, base || undefined).protocol);
    } catch (e) {
      return false;
    }
  },

  /**
   * Extract query parameters from a URL
   * @memberof pryv.utils
   * @param {string} url - URL to parse
   * @returns {Object.<string, string>} Object with key-value pairs of query parameters
   */
  getQueryParamsFromURL: function (url) {
    /** @type {Object.<string, string>} */
    const vars = {};
    const QUERY_REGEXP = /[?#&]+([^=&]+)=([^&]*)/g;
    url.replace(QUERY_REGEXP,
      // @ts-ignore - replace callback is used for side effects
      function (m, key, value) {
        // a malformed escape (`%` not followed by hex) is kept as is rather
        // than throwing: any page URL reaches this parser
        try {
          vars[key] = decodeURIComponent(value);
        } catch (e) {
          vars[key] = value;
        }
      });
    return vars;
  }
};

// TODO: remove following deprecated aliases with next major version

/**
 * @deprecated Renamed to `extractTokenAndAPIEndpoint()`
 */
utils.extractTokenAndApiEndpoint = utils.extractTokenAndAPIEndpoint;

/**
 * @deprecated Renamed to `buildAPIEndpoint()`
 */
// TODO: remove deprecated alias with next major version
utils.buildPryvApiEndpoint = utils.buildAPIEndpoint;

// --------------- typedfs ------------------------------- //

/**
 * Timeout and cancellation of a request (see `Connection.options`).
 * @typedef {Object} RequestOptions
 * @property {AbortSignal|Array<AbortSignal>|null} [signal] - aborting it cancels the request
 * @property {number|null} [timeoutMs] - cut the request (headers and body) after this many milliseconds; 0: no timeout;
 *   null or absent: the default (the connection's or service's, else none)
 */

/**
 * An object with two properties: token & apiEndpoint
 * @typedef {Object} TokenAndEndpoint
 * @property {string} [token] Authorization token
 * @property {string} endpoint url of API endpoint
 */

/**
 * A String url of the form http(s)://{token}@{apiEndpoint}
 * @typedef {string} APIEndpoint
 */

/**
 * Decomposed form of an APIEndpoint, returned by `decomposeAPIEndpoint`.
 * `token` and `username` are `null` when the endpoint doesn't carry a
 * token / doesn't match the `service.info.api` template. `host` is the
 * canonical platform host (no `<username>.` subdomain prefix in
 * subdomain-style deployments).
 * @typedef {Object} DecomposedAPIEndpoint
 * @property {string|null} token
 * @property {string|null} username
 * @property {string} host
 */

/**
 * Common Meta are returned by each standard call on the API https://api.pryv.com/reference/#in-method-results
 * @typedef {Object} CommonMeta
 * @property {string} apiVersion The version of the API in the form {major}.{minor}.{revision}. Mirrored in HTTP header API-Version.
 * @property {number} serverTime The current server time as a timestamp in second. Keeping track of server time is necessary to properly handle time in API calls.
 * @property {string} serial The serial will change every time the core or register is updated. If you compare it with the serial of a previous response and notice a difference, you should reload the service information.
 */
