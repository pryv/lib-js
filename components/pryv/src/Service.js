/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
const utils = require('./utils.js');
const PryvError = require('./lib/PryvError.js');
const MfaRequiredError = require('./lib/MfaRequiredError.js');
const handoff = require('./lib/handoff.js');
const pollUrls = require('./lib/pollUrls.js');
const pollProof = require('./lib/pollProof.js');
const homeCore = require('./lib/homeCore.js');
// Connection is required at the end of this file to allow circular requires.
const Assets = require('./ServiceAssets.js');

/**
 * @class pryv.Service
 * A Pryv.io deployment is a unique "Service", as an example **Pryv Lab** is a service, deployed with the domain name **pryv.me**.
 *
 * `pryv.Service` exposes tools to interact with Pryv.io at a "Platform" level.
 *
 *  ##### Initizalization with a service info URL
```js
const service = new pryv.Service('https://reg.pryv.me/service/info');
```

- With the content of a serviceInfo configuration

Service information properties can be overriden with specific values. This might be usefull to test new designs on production platforms.

```js
const serviceInfoUrl = 'https://reg.pryv.me/service/info';
const serviceCustomizations = {
  name: 'Pryv Lab 2',
  assets: {
    definitions: 'https://pryv.github.io/assets-pryv.me/index.json'
  }
}
const service = new pryv.Service(serviceInfoUrl, serviceCustomizations);
```

 * @memberof pryv
 *
 * @constructor
 * @param {string} serviceInfoUrl Url point to /service/info of a Pryv platform see: {@link https://api.pryv.com/reference/#service-info}
 * @param {Object} [serviceCustomizations] overrides of service info properties
 * @param {RequestOptions} [options] `timeoutMs` and / or `signal` for every HTTP request of this service (service
 *   info, assets, sign-in, MFA, registration, access requests and their polling); kept as `service.options`, change
 *   them at any time. A Service created by a Connection shares the connection's `options`.
 */
class Service {
  constructor (serviceInfoUrl, serviceCustomizations, options) {
    /** @type {RequestOptions} */
    this.options = options || { timeoutMs: 0, signal: null };
    this._serviceInfo = null;
    this._assets = null;
    this._polling = false;
    this._serviceInfoUrl = serviceInfoUrl;
    this._pryvServiceCustomizations = serviceCustomizations;
    /** @type {Map<string, string>} token-less endpoint by username, on a path-style platform */
    this._homeEndpoints = new Map();
  }

  /**
   * Return service info parameters info known of fetch it if needed.
   * Example
   *  - name of a platform
   *    `const serviceName = await service.info().name`
   * @see ServiceInfo For details on available properties.
   * @param {boolean} [forceFetch] If true, will force fetching service info.
   * @returns {Promise<ServiceInfo>} Promise to Service info Object
   */
  async info (forceFetch) {
    if (forceFetch || !this._serviceInfo) {
      let baseServiceInfo = {};
      if (this._serviceInfoUrl) {
        const { body } = await utils.fetchGet(this._serviceInfoUrl, undefined, undefined, this.options);
        baseServiceInfo = body;
      }
      Object.assign(baseServiceInfo, this._pryvServiceCustomizations);
      // @ts-ignore - baseServiceInfo is populated from body or customizations
      this.setServiceInfo(baseServiceInfo);
    }
    return this._serviceInfo;
  }

  /**
   * Check if a service supports High Frequency Data Sets
   * @returns {Promise<boolean>} Promise resolving to true if HF is supported
   */
  async supportsHF () {
    const infos = await this.info();
    return (infos.features == null || infos.features.noHF !== true);
  }

  /**
   * Whether the platform supports `events.get` content/clientData query
   * conditions (`features.contentQueries` in service info). Older platforms
   * reject the parameters with a 400 — use this to pick a fallback path.
   * @returns {Promise<boolean>}
   */
  async supportsContentQueries () {
    const infos = await this.info();
    return infos.features != null && infos.features.contentQueries === true;
  }

  /**
   * Check if a service has username in the hostname or in the path of the API.
   * @returns {Promise<boolean>} Promise resolving to true if the service does not rely on DNS to find a host related to a username
   */
  async isDnsLess () {
    const infos = await this.info();
    const hostname = infos.api.split('/')[2];
    return !hostname.includes('{username}');
  }

  /**
   * @private
   * @param {ServiceInfo} serviceInfo
   */
  setServiceInfo (serviceInfo) {
    if (!serviceInfo.name) {
      throw new Error('Invalid data from service/info');
    }
    // cleanup serviceInfo for eventual url not finishing by "/"
    // code will be obsolete with next version of register
    ['access', 'api', 'register'].forEach((key) => {
      if (serviceInfo[key].slice(-1) !== '/') {
        serviceInfo[key] += '/';
      }
    });
    this._serviceInfo = serviceInfo;
    // home cores were resolved against the previous template
    this._homeEndpoints = new Map();
  }

  /**
   * Return assets property content
   * @param {boolean} [forceFetch] If true, will force fetching service info.
   * @returns {Promise<ServiceAssets|null>} Promise to ServiceAssets
   */
  async assets (forceFetch) {
    if (!forceFetch && this._assets) {
      return this._assets;
    } else {
      const serviceInfo = await this.info();
      if (!serviceInfo.assets || !serviceInfo.assets.definitions) {
        console.log('Warning: no assets for this service');
        return null;
      }
      this._assets = await Assets.setup(serviceInfo.assets.definitions, this.options);
      return this._assets;
    }
  }

  /**
   * Return service info parameters info known or null if not yet loaded
   * @returns {ServiceInfo} Service Info definition
   */
  infoSync () {
    return this._serviceInfo;
  }

  /**
   * Return an API endpoint from a username and token.
   *
   * On a platform whose API is path-style (`https://<core>/{username}/`), the
   * account may live on another core than the one the template names (a
   * multi-core platform): its home core is asked once per username from the
   * register (`GET <register>cores?username=`) and the endpoint is built on
   * it. When the register does not answer it (unknown account, older
   * platform, network), the endpoint is built from the template, as on a
   * platform with the username in the host name. An `http:` core under an
   * `https:` template is never used. The register named by the service info
   * thus decides which core receives the credentials. The home core is kept
   * for the life of the `Service`: an account moved to another core since is
   * found again only by the calls that retry a `421` (`login`, MFA, password
   * reset), or with a new `Service`.
   * @param {string} username - The username
   * @param {string} [token] - Optional authorization token
   * @returns {Promise<APIEndpoint>} Promise resolving to the API endpoint URL
   */
  async apiEndpointFor (username, token) {
    const serviceInfo = await this.info();
    const templated = Service.buildAPIEndpoint(serviceInfo, username, token);
    if (!homeCore.isPathStyle(serviceInfo.api)) return templated;
    const endpoint = await this._homeEndpoint(serviceInfo, username);
    return utils.buildAPIEndpoint({ endpoint, token });
  }

  /**
   * @private
   * The token-less endpoint of `username` on its home core (path-style
   * platforms): the one already resolved, else from the register's answer,
   * else from the template.
   * @param {ServiceInfo} serviceInfo
   * @param {string} username - checked by the caller
   * @returns {Promise<string>}
   */
  async _homeEndpoint (serviceInfo, username) {
    const known = this._homeEndpoints.get(username);
    if (known != null) return known;
    const templated = Service.buildAPIEndpoint(serviceInfo, username);
    const answer = await this._registeredCore(serviceInfo, username);
    if (!answer.answered) return templated;
    let endpoint = templated;
    if (answer.coreUrl != null) {
      // an http core under an https template is not followed (no downgrade)
      if (!homeCore.keepsScheme(serviceInfo.api, answer.coreUrl)) return templated;
      endpoint = utils.buildAPIEndpoint({ endpoint: homeCore.endpointOn(serviceInfo.api, answer.coreUrl, username) });
    }
    this._homeEndpoints.set(username, endpoint);
    return endpoint;
  }

  /**
   * @private
   * Ask the register which core holds `username`. Best effort: any failure
   * (not found, an older platform, network) is "not answered", except a
   * cancellation by the caller's signal, which is thrown.
   * @param {ServiceInfo} serviceInfo
   * @param {string} username - checked by the caller
   * @returns {Promise<{ answered: boolean, url: URL|null, coreUrl: URL|null }>}
   *   `url`: the url answered (when an absolute http(s) URL); `coreUrl`: the
   *   home core when it is another core than the template's
   */
  async _registeredCore (serviceInfo, username) {
    const none = { answered: false, url: null, coreUrl: null };
    try {
      const { response, body } = await utils.fetchGet(
        serviceInfo.register + 'cores', { username }, undefined, this.options
      );
      if (!response.ok || body == null || body.core == null) return none;
      return {
        answered: true,
        url: homeCore.httpUrl(body.core.url),
        coreUrl: homeCore.otherHomeCore(serviceInfo.api, username, body.core.url)
      };
    } catch (e) {
      const signals = [this.options?.signal].flat().filter((s) => s != null);
      if (signals.some((s) => s.aborted)) throw e;
      return none;
    }
  }

  /**
   * @private
   * POST `data` to `path` of `username`'s API endpoint (no token). On a
   * path-style platform, a `421` `wrong-core` answer is retried once on the
   * core it names, only when the platform's register names that same core as
   * the account's home: credentials never go to a host that only a `421`
   * answer named. Any other answer is returned as is.
   * @param {string} username
   * @param {string} path - e.g. `auth/login`
   * @param {Object} data
   * @param {Object} [headers]
   * @returns {Promise<{ response: Response, body: any, endpoint: string }>}
   *   `endpoint`: the token-less endpoint that gave the answer
   */
  async _postToUser (username, path, data, headers) {
    const serviceInfo = await this.info();
    let endpoint = await this.apiEndpointFor(username);
    let { response, body } = await utils.fetchPost(endpoint + path, data, headers, this.options);
    if (response.status === 421 && homeCore.isPathStyle(serviceInfo.api)) {
      const home = await this._confirmedHomeEndpoint(serviceInfo, username, body, endpoint);
      if (home != null) {
        endpoint = home;
        ({ response, body } = await utils.fetchPost(endpoint + path, data, headers, this.options));
      }
    }
    return { response, body, endpoint };
  }

  /**
   * @private
   * The endpoint to retry a `421` `wrong-core` answer on, or null. The
   * answer's `coreUrl` must be an absolute http(s) URL (`https:` under an
   * `https:` template), and the register
   * (asked again, not from cache) must name the same core as the account's
   * home: the register is the platform's own, declared in its service info,
   * which is what the first request was trusted on.
   * @param {ServiceInfo} serviceInfo
   * @param {string} username
   * @param {any} body - the 421 answer
   * @param {string} triedEndpoint - the endpoint that answered 421
   * @returns {Promise<string|null>}
   */
  async _confirmedHomeEndpoint (serviceInfo, username, body, triedEndpoint) {
    const error = body && body.error;
    if (error == null || error.id !== 'wrong-core') return null;
    const coreUrl = homeCore.httpUrl(error.coreUrl);
    if (!homeCore.keepsScheme(serviceInfo.api, coreUrl)) return null;
    const answer = await this._registeredCore(serviceInfo, username);
    if (!answer.answered || !homeCore.sameLocation(answer.url, coreUrl)) return null;
    const endpoint = utils.buildAPIEndpoint({ endpoint: homeCore.endpointOn(serviceInfo.api, coreUrl, username) });
    if (homeCore.sameLocation(homeCore.httpUrl(endpoint), homeCore.httpUrl(triedEndpoint))) return null;
    this._homeEndpoints.set(username, endpoint);
    return endpoint;
  }

  /**
   * Return an API endpoint from a username, token and ServiceInfo.
   * This method is rarely used. See **apiEndpointFor** as an alternative.
   * @param {ServiceInfo} serviceInfo - The service info object containing API URL template
   * @param {string} username - The username
   * @param {string} [token] - Optional authorization token
   * @returns {APIEndpoint} The constructed API endpoint URL
   */
  static buildAPIEndpoint (serviceInfo, username, token) {
    // A username is letters, digits and `-`: anything else (a `/`, `@`, `.`
    // or `:`) would move the endpoint, and the password or token sent to it,
    // to another host or path.
    if (typeof username !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(username)) {
      throw new PryvError('Invalid username: it cannot be placed in an apiEndpoint');
    }
    const endpoint = serviceInfo.api.replace('{username}', username);
    return utils.buildAPIEndpoint({ endpoint, token });
  }

  /**
   * Issue a "login call on the Service" return a Connection on success
   * **! Warning**: the token of the connection will be a "Personal" token that expires
   *
   * On a path-style multi-core platform the login goes to the account's home
   * core (see `apiEndpointFor`); a `421` `wrong-core` answer is retried once on
   * its `coreUrl` when the register names that same core, and the connection
   * is on the core that answered.
   * @see https://api.pryv.com/reference-full/#login-user
   * @param {string} username
   * @param {string} password
   * @param {string} appId
   * @param {string} [originHeader=service-info.register] Only for Node.js. If not set will use the register value of service info. In browsers this will overridden by current page location.
   * @throws {Error} on invalid login
   */
  async login (username, password, appId, originHeader) {
    const headers = {};
    originHeader = originHeader || (await this.info()).register;
    if (!utils.isBrowser()) {
      headers.Origin = originHeader;
    }
    const { response, body, endpoint } = await this._postToUser(
      username,
      'auth/login',
      { username, password, appId },
      headers
    );

    if (!response.ok) {
      throw PryvError.fromApiResponse(response, body);
    }

    if (body && body.mfaToken) {
      throw new MfaRequiredError(body.mfaToken, response, body);
    }

    if (!body || !body.token) {
      // The answer rides on `innerObject`, never in the message (it may hold secrets).
      throw new PryvError('Invalid login response: no token', body);
    }
    return new Connection(
      // on the core that answered (the home core on a multi-core platform)
      utils.buildAPIEndpoint({ endpoint, token: body.token }),
      this // Pre load Connection with service
    );
  }

  /**
   * Re-trigger an MFA challenge (e.g. resend SMS) during a pending login.
   * Use after `login()` threw `MfaRequiredError` if the user needs another
   * SMS code.
   *
   * @param {string} userId
   * @param {string} mfaToken - From `MfaRequiredError.mfaToken`
   * @returns {Promise<void>}
   * @throws {PryvError} on 4xx/5xx (e.g. invalid/expired mfaToken)
   */
  async mfaChallenge (userId, mfaToken) {
    if (!userId || !mfaToken) {
      throw new PryvError('mfaChallenge requires userId and mfaToken');
    }
    const { response, body } = await this._postToUser(userId, 'mfa/challenge', {}, {
      Authorization: mfaToken
    });
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
  }

  /**
   * Finish an MFA-protected login by submitting the SMS code. Returns a
   * fully-formed `Connection` (parallel to `Service.login`).
   *
   * @param {string} userId
   * @param {string} mfaToken - From `MfaRequiredError.mfaToken`
   * @param {string} code - The SMS verification code
   * @returns {Promise<Connection>}
   * @throws {PryvError} on bad code, expired mfaToken, etc.
   */
  async mfaVerify (userId, mfaToken, code) {
    if (!userId || !mfaToken || code == null) {
      throw new PryvError('mfaVerify requires userId, mfaToken, code');
    }
    const { response, body, endpoint } = await this._postToUser(userId, 'mfa/verify', { code }, {
      Authorization: mfaToken
    });
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
    if (!body || !body.token) {
      throw new PryvError('mfa.verify did not return a token', body);
    }
    return new Connection(
      utils.buildAPIEndpoint({ endpoint, token: body.token }),
      this
    );
  }

  /**
   * Check whether a username is registered on this service.
   * One round-trip via `POST <register>/<userId>/server`.
   *
   * @param {string} userId - The username to check
   * @returns {Promise<boolean>} `true` if registered, `false` on 404
   * @throws {PryvError} on network errors or non-404 API errors
   */
  async userExists (userId) {
    const serviceInfo = await this.info();
    const url = serviceInfo.register + encodeURIComponent(userId) + '/server';
    const { response, body } = await utils.fetchPost(url, {}, undefined, this.options);
    if (response.ok) return true;
    if (response.status === 404) return false;
    throw PryvError.fromApiResponse(response, body);
  }

  /**
   * Resolve an email address to a username on this service.
   * One round-trip via `GET <register>/<email>/uid`.
   *
   * On multi-core services where the platform stores identifiers hashed,
   * the queried node may not host the user and answers `307` with the
   * home node's URL in `{ server }`. `fetch` follows the redirect
   * transparently; for HTTP clients that do not auto-follow, this method
   * also follows the `{ server }` hint once explicitly.
   *
   * @param {string} email - The email to look up
   * @returns {Promise<string|null>} The username, or `null` if unknown
   * @throws {PryvError} on network errors or non-404 API errors
   */
  async userIdForEmail (email) {
    const serviceInfo = await this.info();
    const url = serviceInfo.register + encodeURIComponent(email) + '/uid';
    let { response, body } = await utils.fetchGet(url, undefined, undefined, this.options);
    if (response.status === 307 && body && body.server) {
      const home = body.server.endsWith('/') ? body.server : body.server + '/';
      const homeUrl = home + 'reg/' + encodeURIComponent(email) + '/uid';
      ({ response, body } = await utils.fetchGet(homeUrl, undefined, undefined, this.options));
    }
    if (response.ok) return (body && (body.uid || body.username)) || null;
    if (response.status === 404) return null;
    throw PryvError.fromApiResponse(response, body);
  }

  /**
   * Fetch the raw hostings tree advertised by `<register>/hostings`.
   *
   * Returns the nested API shape `{ regions: { <region>: { zones:
   * { <zone>: { hostings: { <key>: { name, description, availableCore,
   * available } } } } } } }`. For a flat list ready to render in a UI,
   * use `flatHostings()`.
   *
   * @returns {Promise<Object>} the raw `/reg/hostings` body
   * @throws {PryvError} on non-2xx
   */
  async availableHostings () {
    const serviceInfo = await this.info();
    const { response, body } = await utils.fetchGet(
      serviceInfo.register + 'hostings', undefined, undefined, this.options
    );
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
    return body;
  }

  /**
   * Flatten `availableHostings()` into a list of `{ key, name, description,
   * region, zone, availableCore, available }` items.
   *
   * @returns {Promise<Array<Object>>}
   * @throws {PryvError} on non-2xx
   */
  async flatHostings () {
    const tree = await this.availableHostings();
    const out = [];
    const regions = (tree && tree.regions) || {};
    for (const [regionKey, region] of Object.entries(regions)) {
      const zones = (region && region.zones) || {};
      for (const [zoneKey, zone] of Object.entries(zones)) {
        const hostings = (zone && zone.hostings) || {};
        for (const [key, h] of Object.entries(hostings)) {
          if (!h) continue;
          out.push({
            key,
            name: h.name,
            description: h.description,
            region: regionKey,
            zone: zoneKey,
            availableCore: h.availableCore,
            available: h.available === true
          });
        }
      }
    }
    return out;
  }

  /**
   * Register a new user on this service.
   *
   * Hides the v1/v2 register endpoint difference. v2 platforms (service
   * version >= 2.0 or >= 1.6) accept camelCase fields at `<register>users`;
   * older v1 service-register expects mixed-case fields at `<register>user`.
   *
   * Pass `hosting: 'auto'` to use the first hosting flagged `available: true`
   * in `flatHostings()` — useful for tests and single-hosting platforms.
   *
   * @param {Object} opts
   * @param {string} opts.username
   * @param {string} opts.password
   * @param {string} opts.email
   * @param {string} opts.hosting - Hosting key (use `service.flatHostings()` to discover) or `'auto'`
   * @param {string} opts.appId
   * @param {string} [opts.language='en']
   * @param {string} [opts.invitationToken='enjoy']
   * @param {string} [opts.referer]
   * @returns {Promise<{ username: string, apiEndpoint: string }>}
   * @throws {PryvError} on duplicate username, weak password, etc.
   */
  async createUser (opts) {
    if (!opts || !opts.username || !opts.password || !opts.email ||
        !opts.hosting || !opts.appId) {
      throw new PryvError(
        'createUser requires username, password, email, hosting, appId'
      );
    }
    const serviceInfo = await this.info();
    const isModern = supportsCamelCaseRegister(serviceInfo.version);
    const language = opts.language || 'en';
    const invitationToken = opts.invitationToken || 'enjoy';

    let hosting = opts.hosting;
    if (hosting === 'auto') {
      const flat = await this.flatHostings();
      const first = flat.find(h => h.available);
      if (!first) {
        throw new PryvError(
          'createUser({ hosting: "auto" }): no hosting flagged available'
        );
      }
      hosting = first.key;
    }

    let url, payload;
    if (isModern) {
      url = serviceInfo.register + 'users';
      payload = {
        appId: opts.appId,
        username: opts.username,
        password: opts.password,
        email: opts.email,
        hosting,
        language,
        invitationToken,
        ...(opts.referer != null && { referer: opts.referer })
      };
    } else {
      url = serviceInfo.register + 'user';
      payload = {
        appid: opts.appId,
        username: opts.username,
        password: opts.password,
        email: opts.email,
        hosting,
        languageCode: language,
        invitationtoken: invitationToken,
        ...(opts.referer != null && { referer: opts.referer })
      };
    }
    const { response, body } = await utils.fetchPost(url, payload, undefined, this.options);
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
    // a home core looked up before the account existed is not reused
    this._homeEndpoints.delete(opts.username);
    const apiEndpoint = await this.apiEndpointFor(opts.username);
    return { username: opts.username, apiEndpoint };
  }

  /**
   * Trigger a password-reset email for the given user.
   * Pre-auth — no token required.
   *
   * @param {string} userId
   * @param {string} appId
   * @returns {Promise<void>}
   * @throws {PryvError} on 4xx/5xx
   */
  async requestPasswordReset (userId, appId) {
    if (!userId || !appId) {
      throw new PryvError('requestPasswordReset requires userId and appId');
    }
    const { response, body } = await this._postToUser(userId, 'account/request-password-reset', {
      appId,
      username: userId
    });
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
  }

  /**
   * Start an access-request flow. Posts to the platform's auth endpoint
   * (`serviceInfo.access`) and returns the envelope the consumer needs to
   * present an approve-link to the user and poll for completion.
   *
   * `Browser.setupAuth` already wraps this for the high-level browser flow.
   * Use this method when you're a non-browser caller (CLI, native app, bot)
   * or building your own UI on top.
   *
   * @param {Object} authRequest - The auth-request body
   * @param {string} authRequest.requestingAppId
   * @param {Array<{ streamId: string, level: string, defaultName: string }>} authRequest.requestedPermissions
   * @param {Object} [authRequest.consent] - Says how the consent screen
   *   should present each requested permission. `mandatory` and `optIn`
   *   name permission ids (a stream permission's `streamId`, a feature
   *   permission's `feature`); an id in neither list is optional and
   *   shown pre-selected. Ignored by cores that predate it, so the flow
   *   falls back to all-or-nothing rather than failing: the returned
   *   `consent` tells you which happened.
   * @param {boolean} [authRequest.consent.allowUserChoice=false] - false
   *   means the user may only accept the whole set or deny.
   * @param {string[]} [authRequest.consent.mandatory] - ids the user
   *   cannot leave out.
   * @param {string[]} [authRequest.consent.optIn] - ids offered NOT
   *   pre-selected, so the user has to choose them.
   * @param {string} [authRequest.languageCode='en']
   * @param {string} [authRequest.returnURL] - URL the auth page returns
   *   to after the decision, sent as is (the 'auto#' / 'self#' shortcuts
   *   are resolved only by the sign-in button, not here).
   * @param {string} [authRequest.referer]
   * @param {Object} [authRequest.clientData]
   * @param {string} [authRequest.deviceName]
   * @param {number} [authRequest.expireAfter]
   * @param {boolean} [authRequest.actAsManagedOnly] - true: the access must
   *   be granted for an account the user manages; requires `actAs: 'allow'`
   *   or a username.
   * @param {Object} [authRequest.requesterDisplay] - How the auth page may
   *   name your app when the platform's app catalog does not know
   *   `requestingAppId`. Shown as self-declared (with the app id and a
   *   "not verified" note), never in place of a catalog entry.
   * @param {string|Object<string, string>} authRequest.requesterDisplay.name -
   *   text, or texts by language code (1 to 64 characters each).
   * @param {string} [authRequest.requesterDisplay.logoUri] - https URL; shown
   *   only when its host is on the platform's `access:logoHosts` list, else
   *   dropped (the request still succeeds).
   * @param {string|Object<string, string>} [authRequest.requesterDisplay.purpose] -
   *   one line of text, or texts by language code (1 to 140 characters each).
   * @param {string} [authRequest.pollChallenge] - your own poll challenge
   *   (base64url SHA-256 of a verifier you keep, RFC 7636 S256), sent as
   *   given; prefer `options.pollProof`.
   * @param {Object} [options]
   * @param {boolean} [options.pollProof=false] - true: this library creates a
   *   poll proof (sends its challenge with the request). When the core stored
   *   it, the envelope carries `pollVerifier`, and the accepted request's
   *   credentials are delivered only to a poll that shows it
   *   (`pollAccessRequest` / `connectFromKey` in this process find it by key;
   *   another process passes it as `options.pollVerifier`).
   * @returns {Promise<{ key: string, authUrl: string, poll: string, pollRateMs: number, consent?: Object, cmcInvites?: Array<Object>, actAsManagedOnly?: true, requesterDisplay?: Object, pollChallengeMethod?: 'S256', pollVerifier?: string }>}
   *   `consent`, `cmcInvites`, `actAsManagedOnly`, `requesterDisplay` and
   *   `pollChallengeMethod` are echoed back only by a core that understood
   *   them, which is how you detect support. `requesterDisplay` comes back in
   *   the form the core stored (without `logoUri` when the logo host is not
   *   allowed), and is absent when the platform does not show declared names.
   *   `pollVerifier`: with `options.pollProof`, when the core stored the challenge.
   * @throws {PryvError} on non-2xx
   */
  async startAccessRequest (authRequest, options) {
    if (!authRequest || !authRequest.requestingAppId) {
      throw new PryvError(
        'startAccessRequest requires authRequest.requestingAppId'
      );
    }
    const serviceInfo = await this.info();
    // `pollProof` is a setting of this library (the browser flows), never sent
    /** @type {Object<string, any>} */
    const request = Object.assign({}, authRequest);
    delete request.pollProof;
    // a caller that sends its own challenge keeps its verifier itself
    const proof = options?.pollProof === true && request.pollChallenge == null
      ? await pollProof.createPollProof()
      : null;
    if (proof != null) request.pollChallenge = proof.challenge;
    const { response, body } = await utils.fetchPost(
      serviceInfo.access,
      request,
      undefined,
      this.options
    );
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
    if (!body || !body.key || !body.poll) {
      throw new PryvError('Invalid access-request response: no key or poll', body);
    }
    const envelope = {
      key: body.key,
      authUrl: body.authUrl || body.url,
      poll: body.poll,
      pollRateMs: body.poll_rate_ms != null ? body.poll_rate_ms : body.pollRateMs
    };
    // Present only when the core understood a `consent` sidecar. Absent
    // means the annotations were ignored and the consent screen will be
    // all-or-nothing, which a caller may want to know before showing the
    // approve link.
    if (body.consent != null) envelope.consent = body.consent;
    // Same for consent invites: echoed only by a core that understood them.
    if (body.cmcInvites != null) envelope.cmcInvites = body.cmcInvites;
    // Echoed only by a core that understood `actAsManagedOnly`: an older core
    // drops the field, and the auth page then behaves per `actAs` alone.
    if (body.actAsManagedOnly === true) envelope.actAsManagedOnly = true;
    // Echoed in its stored form only by a core that stored it: absent from an
    // older core, or when the platform does not show declared names.
    if (body.requesterDisplay != null) envelope.requesterDisplay = body.requesterDisplay;
    // Echoed only by a core that stored the poll challenge: the verifier is
    // then required to collect the accepted request.
    let verifier;
    if (pollProof.echoed(body)) {
      envelope.pollChallengeMethod = pollProof.METHOD;
      if (proof != null) verifier = envelope.pollVerifier = proof.verifier;
    }
    // polling by key (pollAccessRequest, connectFromKey) then reaches the
    // core that holds the request, with its verifier
    pollUrls.remember(envelope.key, envelope.poll, verifier);
    return envelope;
  }

  /**
   * Poll an in-progress access request once. Accepts either:
   *   - a `key` returned by `startAccessRequest` (polls the poll URL the
   *     server issued for it when this process started the request, else
   *     `serviceInfo.access + key`)
   *   - a full poll URL (use as-is — recommended, since the server-issued
   *     URL is canonical and may point at a specific core: on a multi-core
   *     platform `access + key` can reach a core that does not know the
   *     request).
   *
   * Returns the raw body. Inspect `body.status` to drive the flow:
   *   - `'NEED_SIGNIN'` → user has not interacted yet; keep polling.
   *   - `'ACCEPTED'`    → `body.apiEndpoint` + `body.username`, plus either
   *     `body.token` (inline) or a one-time `body.handoff` key (shared-secret
   *     delivery). Prefer `connectFromKey`, which handles both shapes.
   *   - `'REFUSED'`     → user declined.
   *
   * A request started with a poll proof (`startAccessRequest` with
   * `options.pollProof`, or the sign-in button) is collected only with its
   * verifier, sent in the `Pryv-Poll-Verifier` header: `options.pollVerifier`,
   * else the one this process kept for that key or poll URL, else none.
   * For a request this process started, the verifier goes only to the poll
   * URL the server issued: another URL that carries its key throws
   * `poll-url-mismatch`. Never combine `options.pollVerifier` with a poll URL
   * read from a return address (a crafted link can point it at another host,
   * which would receive the verifier): pass the key, or the `poll` URL kept
   * from `startAccessRequest`.
   *
   * @param {string} keyOrPollUrl
   * @param {Object} [options]
   * @param {string} [options.pollVerifier] - the poll verifier of the request
   *   (`pollVerifier` of the `startAccessRequest` envelope), when another
   *   process started it; never with a poll URL read from a return address
   * @returns {Promise<Object>}
   * @throws {PryvError} on transport errors or non-2xx-and-not-403-REFUSED
   *   (a wrong verifier: id `invalid-poll-verifier`); id
   *   `poll-verifier-required` when the request is accepted but its
   *   credentials were withheld because no verifier was shown; id
   *   `poll-url-mismatch` (nothing sent) as above
   */
  async pollAccessRequest (keyOrPollUrl, options) {
    if (!keyOrPollUrl) {
      throw new PryvError('pollAccessRequest requires a key or poll URL');
    }
    const isUrl = /^https?:\/\//.test(keyOrPollUrl);
    // the request this process started, if any: its server-issued poll URL
    // is the only place its verifier goes
    const known = pollUrls.find(keyOrPollUrl);
    const verifier = options?.pollVerifier ?? known?.verifier ?? undefined;
    if (known != null && isUrl && keyOrPollUrl !== known.pollUrl && verifier != null) {
      throw pollProof.pollUrlMismatchError();
    }
    let pollUrl = keyOrPollUrl;
    if (!isUrl) {
      // the core-specific URL the server issued, when this process started
      // the request; `access + key` may reach another core on a multi-core
      // platform
      pollUrl = known?.pollUrl ?? null;
      if (pollUrl == null) {
        const serviceInfo = await this.info();
        pollUrl = serviceInfo.access + keyOrPollUrl;
      }
    }
    const { response, body } = await utils.fetchGet(pollUrl, undefined, pollProof.verifierHeader(verifier), this.options);
    // 403 with status=REFUSED is the canonical "user declined" terminal
    // state — treat as a successful poll, not an error (matches the
    // behaviour of `Auth/AuthController.js`).
    if (response.status === 403 && body && body.status === 'REFUSED') {
      return body;
    }
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
    // accepted, but the credentials were withheld: no ACCEPTED body without them
    if (pollProof.isWithheld(body)) throw pollProof.verifierRequiredError();
    return body;
  }

  /**
   * Resolve a completed auth-flow polling key into a `Connection`.
   *
   * Pairs with `Service.startAccessRequest` / `Service.pollAccessRequest`
   * and the headless polling pattern: the calling app holds only the
   * `key` returned by the auth-flow (not the underlying token /
   * apiEndpoint), and uses this method to build a working `Connection`.
   *
   * The implementation polls the request once (at the server-issued poll
   * URL when this process started it, else `<access>/<key>`, which may
   * miss the request on a multi-core platform); the call MUST be
   * made while the access request is still readable in the ACCEPTED
   * state. Servers keep a decided request only for a short retention
   * window after it is first polled (default 2 minutes, operator setting
   * `access.terminalRetentionMs`), so call this promptly after the flow
   * completes; afterwards the key is unknown. (`expireAfter` on the
   * access request is the lifetime of the access created, not of the key.)
   *
   * When the request asked for shared-secret delivery the ACCEPTED body
   * carries a one-time `handoff` key instead of the token; this redeems it
   * exactly once and caches the result keyed by `key`, so it is safe to call
   * more than once for the same key (the second call reuses the cache rather
   * than hitting the already-consumed one-time secret). A retrieve that finds
   * the secret gone throws a `PryvError` (id `credential-handoff-failed`);
   * restart the auth request.
   *
   * A request started with a poll proof is collected only with its verifier
   * (see `pollAccessRequest`): the process that started it finds it by key;
   * another process passes `options.pollVerifier`, or gets a `PryvError` with
   * id `poll-verifier-required`.
   *
   * @param {string} key - polling key from `startAccessRequest`
   * @param {Object} [options]
   * @param {string} [options.pollVerifier] - the poll verifier of the request
   * @returns {Promise<Connection>}
   * @throws {PryvError} if the key is not ACCEPTED (NEED_SIGNIN, REFUSED, ERROR),
   *   its credentials were withheld (`poll-verifier-required`) or the
   *   hand-off secret could not be retrieved
   */
  async connectFromKey (key, options) {
    if (!key) {
      throw new PryvError('connectFromKey requires a key');
    }
    // A prior resolve (this call, or the AuthController polling loop) may have
    // already redeemed the one-time secret; reuse it rather than re-polling.
    const cached = handoff.cacheGet(key);
    if (cached != null) return new Connection(cached.apiEndpoint, this);

    const body = await this.pollAccessRequest(key, options);
    if (body.status !== 'ACCEPTED') {
      throw new PryvError(
        'connectFromKey: access is not ACCEPTED (status=' + body.status + ')'
      );
    }
    if (handoff.isHandoffBody(body)) {
      const entry = await handoff.resolveHandoff(body, key, this.options);
      return new Connection(entry.apiEndpoint, this);
    }
    if (!body.apiEndpoint) {
      throw new PryvError(
        'connectFromKey: ACCEPTED response missing apiEndpoint'
      );
    }
    return new Connection(body.apiEndpoint, this);
  }

  /**
   * Set a new password using a reset token (from the reset email).
   * Pre-auth — no login token required.
   *
   * @param {string} userId
   * @param {string} newPassword
   * @param {string} resetToken
   * @param {string} appId
   * @returns {Promise<void>}
   * @throws {PryvError} on `unknown-or-expired-reset-token`, weak password, etc.
   */
  async resetPassword (userId, newPassword, resetToken, appId) {
    if (!userId || !newPassword || !resetToken || !appId) {
      throw new PryvError(
        'resetPassword requires userId, newPassword, resetToken, appId'
      );
    }
    const { response, body } = await this._postToUser(userId, 'account/reset-password', {
      username: userId,
      newPassword,
      resetToken,
      appId
    });
    if (!response.ok) throw PryvError.fromApiResponse(response, body);
  }
}

/**
 * Detect whether the platform's service-info `version` supports the modern
 * camelCase register endpoint (`POST /users`). v2 service-register routes
 * both, but v1 platforms only accept the mixed-case `POST /user`.
 *
 * @param {string|undefined} version - service-info `version` field
 * @returns {boolean}
 */
function supportsCamelCaseRegister (version) {
  if (!version || typeof version !== 'string') return true; // optimistic: assume v2+
  const m = /^(\d+)\.(\d+)/.exec(version);
  if (!m) return true;
  const major = parseInt(m[1], 10);
  const minor = parseInt(m[2], 10);
  if (major >= 2) return true;
  if (major === 1 && minor >= 6) return true;
  return false;
}

module.exports = Service;

// Require is done after exports to allow circular references
const Connection = require('./Connection');

/**
 * Object to handle Pryv Service Informations https://api.pryv.com/reference/#service-info
 * @typedef {Object} ServiceInfo
 * @property {string} register The URL of the register service.
 * @property {string} access The URL of the access page.
 * @property {string} api The API endpoint format.
 * @property {string} name The platform name.
 * @property {string} home The URL of the platform's home page.
 * @property {string} support The email or URL of the support page.
 * @property {string} terms The terms and conditions, in plain text or the URL displaying them.
 * @property {string} eventTypes The URL of the list of validated event types.
 * @property {string} [version] The platform version.
 * @property {Object} [assets] Holder for service specific Assets (icons, css, ...)
 * @property {string} [assets.definitions] URL to json object with assets definitions
 * @property {Object} [features] Platform feature flags
 * @property {boolean} [features.noHF] True if HF data is not supported
 * @property {boolean} [features.contentQueries] True if events.get content/clientData query conditions are supported
 */
