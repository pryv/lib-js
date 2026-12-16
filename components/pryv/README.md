# `pryv`: JS library for Pryv.io

[![codecov](https://codecov.io/gh/pryv/lib-js/graph/badge.svg?token=IDE5F6NFZR)](https://codecov.io/gh/pryv/lib-js)

JavaScript library and add-ons for writing Node.js and browser apps connecting to a Pryv.io platform. It follows the [Pryv.io app guidelines](https://api.pryv.com/guides/app-guidelines/).


## Table of Contents <!-- omit in toc -->

1. [Usage](#usage)
   1. [Importing](#importing)
   2. [Quick example](#quick-example)
   3. [Obtaining a `pryv.Connection`](#obtaining-a-pryvconnection)
   4. [API calls](#api-calls)
   5. [Get events streamed](#get-events-streamed)
   6. [Events with attachments](#events-with-attachments)
   7. [High Frequency (HF) events](#high-frequency-hf-events)
   8. [Service information and assets](#service-information-and-assets)
   9. [`pryv.Browser` & visual assets](#pryvbrowser--visual-assets)
   10. [Customize the authentication process](#customize-the-authentication-process)
   11. [Running examples locally](#running-examples-locally)
2. [Contributing](#contributing)
   1. [Installation](#installation)
   2. [Dev environment basics](#dev-environment-basics)
   3. [Building for the browser](#building-for-the-browser)
   4. [Testing](#testing)
   5. [Publishing](#publishing)
3. [Changelog](#changelog)
4. [License](#license)


## Usage


### Importing

#### NPM

`npm install --save pryv`, then in your code:

```js
const pryv = require('pryv');
```

#### `<script>` tag

```html
<script src="https://api.pryv.com/lib-js/pryv.js"></script>
```

Other distributions available:

- ES6: `https://api.pryv.com/lib-js/pryv-es6.js`
- Library bundled with Socket.IO and Monitor add-ons: `https://api.pryv.com/lib-js/pryv-socket.io-monitor.js`.

#### Add-ons

- Socket.IO: [NPM package](https://www.npmjs.com/package/@pryv/socket.io), [README](https://github.com/pryv/lib-js/tree/master/components/pryv-socket.io#readme)
- Monitor: [NPM package](https://www.npmjs.com/package/@pryv/monitor), [README](https://github.com/pryv/lib-js/tree/master/components/pryv-monitor#readme)
- CMC (Cross-account Messaging & Consent) client helpers: [NPM package](https://www.npmjs.com/package/@pryv/cmc), [README](https://github.com/pryv/lib-js/tree/master/components/pryv-cmc#readme)
- Encryption (client-side event encryption/decryption): [README](https://github.com/pryv/lib-js/tree/master/components/pryv-encryption#readme)
- Aggregate (experimental: events of several accounts as one time-ordered list): [README](https://github.com/pryv/lib-js/tree/master/components/pryv-aggregate#readme)


### Quick example

- [A simple form to save notes and measurements (CodePen)](https://codepen.io/pryv/pen/ExVYemE)


### Obtaining a `pryv.Connection`

A connection is an authenticated link to a Pryv.io account.

#### With an API endpoint

The format of the API endpoint can be found in your platform's [service information](https://api.pryv.com/reference/#service-info) under the `api` property. It usually looks like: `https://{token}@{hostname}`

```js
const apiEndpoint = 'https://ck6bwmcar00041ep87c8ujf90@drtom.pryv.me';
const connection = new pryv.Connection(apiEndpoint);
```

#### With username & token (knowing the service information URL)

```js
const service = new pryv.Service('https://reg.pryv.me/service/info');
const apiEndpoint = await service.apiEndpointFor(username, token);
const connection = new pryv.Connection(apiEndpoint);
```

#### Within a web page with a login button

Here is an implementation of the [Pryv.io authentication process](https://api.pryv.com/reference/#authenticate-your-app):

```html
<!doctype html>
<html>
<head>
  <title>Pryv authentication example</title>
  <script src="https://api.pryv.com/lib-js/pryv.js"></script>
</head>
<body>
  <span id="pryv-button"></span>
  <script>
    var connection = null;

    var authSettings = {
      spanButtonID: 'pryv-button', // id of the <span> that will be replaced by the service-specific button
      onStateChange: authStateChanged, // event listener for authentication steps
      authRequest: { // See: https://api.pryv.com/reference/#auth-request
        requestingAppId: 'lib-js-test',
        languageCode: 'fr', // optional (default: 'en')
        requestedPermissions: [
          {
            streamId: 'test',
            defaultName: 'test',
            level: 'manage'
          },
          {
            streamId: 'location',
            defaultName: 'Location',
            level: 'read'
          }
        ],
        // optional: how the consent screen should present each permission.
        // Ids are a stream permission's streamId (or a feature permission's
        // feature). Ignored by older cores, which fall back to
        // all-or-nothing rather than failing.
        consent: {
          allowUserChoice: true,   // false (the default) = accept all or deny
          mandatory: ['test'],     // required: cannot be unticked
          optIn: ['location']      // offered UNticked; the user opts in
          // a permission in neither list is optional and shown pre-selected
        },
        // optional (core 2.0.0-rc.32+): cross-account messaging invites the
        // user answers in the same sign-in (1 to 8). The ACCEPTED state then
        // carries `cmcInvites`, one outcome per invite ({ acceptEventId, ... },
        // { declined: true } or { reason }), a hint: the requester learns the
        // truth from its own inbox. Declining a mandatory one refuses the sign-in
        // (REFUSED, reasonId 'REFUSED_MANDATORY_CONSENT'). Ignored by older cores.
        // cmcInvites: [{ capabilityUrl: invite.capabilityUrl, mandatory: true }],
        clientData: {
          'app-web-auth:description': {
            'type': 'note/txt', 'content': 'This is a consent message.'
          }
        },
        // referer: 'my test with lib-js', // optional string to track registration source
      }
    };
    var serviceInfoUrl = 'https://api.pryv.com/lib-js/examples/service-info.json';
    (async function () {
      var service = await pryv.Auth.setupAuth(authSettings, serviceInfoUrl);
    })();

    function authStateChanged(state) { // called each time the authentication state changes
      console.log('# Auth state changed:', state);
      if (state.id === pryv.Auth.AuthStates.AUTHORIZED) {
        connection = new pryv.Connection(state.apiEndpoint);
        logToConsole('# Browser succeeded for user ' + connection.apiEndpoint);
      }
      if (state.id === pryv.Auth.AuthStates.SIGNOUT) {
        connection = null;
        logToConsole('# Signed out');
      }
    }
  </script>
</body>
</html>
```

#### With OAuth2 (`pryv.OAuth2Client`)

For apps registered as OAuth2 clients on a Pryv.io deployment, `pryv.OAuth2Client`
drives the authorization-code flow (PKCE). The authorization-server endpoints are
discovered from the issuer via RFC 8414. The `scope` value is a consent-offer
reference (`cmc:<offer-name>`) registered on your OAuth client — the user grants
a granular permission set resolved from that offer, and may untick individual
permissions on the consent screen.

```js
const client = new pryv.OAuth2Client({
  authorizationServer: 'https://host', // Pryv API base URL (issuer)
  clientId: 'my-app',                  // from the app-account registration
  redirectUri: 'https://my-app.example/callback',
  scope: 'cmc:study-A'                 // your registered consent-offer reference
});

// On "Login with Pryv":
await client.redirectToAuthorize();

// On the redirect_uri page:
const connection = await client.handleCallback(window.location.search);
// `connection` is a regular pryv.Connection

// Later, to renew the access token:
const renewed = await client.refresh();
```

The PKCE verifier is generated per flow and stored in `sessionStorage` (pass
`storage` to override). This flow is browser-oriented; the polling flow below
stays fully supported.

> **Requirements.** `pryv.OAuth2Client` uses the ESM-only `oauth4webapi`
> dependency, so `pryv` now requires **Node >= 20.19 (or >= 22.12)**. Consumers
> who bundle `pryv` themselves need an `exports`-field-aware bundler
> (webpack 5 / vite / rollup / esbuild); webpack-4 / browserify users should use
> the prebuilt `dist/` bundle.

#### Fetching access info

[API reference](https://api.pryv.com/reference/#access-info).

```js
const apiEndpoint = 'https://ck6bwmcar00041ep87c8ujf90@drtom.pryv.me';
const connection = new pryv.Connection(apiEndpoint);
const accessInfo = await connection.accessInfo();
```

The result is cached on the connection (pass `true` to fetch it again). When the server answers with an error, for example `invalid-access-token` for an unknown, expired or deleted token, the promise rejects with a `pryv.PryvError` whose `innerObject` is the server's error (`e.innerObject.id`), as `apiOne()` does; a failure is never cached.

#### Using `pryv.Service.login()` _(trusted apps only)_

[API reference](https://api.pryv.com/reference-full/#login-user)

```js
const serviceInfoUrl = 'https://reg.pryv.me/service/info';
const appId = 'lib-js-sample';
const service = new pryv.Service(serviceInfoUrl);
const connection = await service.login(username, password, appId);
```

On a multi-core platform whose API is path-style (`https://<core>/{username}/`), `login()` and `apiEndpointFor()` first ask the platform's register for the account's home core (`GET <register>cores?username=`, once per username and service) and build the endpoint on it. If a core still answers `421` `wrong-core` (the register could not be asked, or the account moved), the call is retried once on the `coreUrl` of the answer, and only when the register names that same core as the account's: credentials never go to a host that only a `421` answer named, and never to an `http:` core when the template is `https:`. So on a path-style platform the register named by the service info decides which core receives the credentials, also for a `Service` whose `serviceCustomizations` override `api` but not `register`: accounts the register places on another core are sent there. Platforms with the username in the host name are unchanged.


### API calls

API calls are based on the "batch" call specification: [Call batch API reference](https://api.pryv.com/reference/#call-batch)

#### Simple usage

```js
const apiCalls = [
  {
    "method": "streams.create",
    "params": { "id": "heart", "name": "Heart" }
  },
  {
    "method": "events.create",
    "params": { "time": 1385046854.282, "streamIds": ["heart"], "type": "frequency/bpm", "content": 90 }
  },
  {
    "method": "events.create",
    "params": { "time": 1385046854.283, "streamIds": ["heart"], "type": "frequency/bpm", "content": 120 }
  }
]

try {
  const result = await connection.api(apiCalls)
} catch (e) {
  // handle error
}
```

#### Advanced usage with optional individual result and progress callbacks

```js
let count = 0;
// the following will be called on each API method result it was provided for
function handleResult(result, apiCall) { console.log('Got result ' + count++ + ': ' + JSON.stringify(result) + ' For call ' + JSON.stringify(apiCall)); }

function progress(percentage) { console.log('Processed: ' + percentage + '%'); }

const apiCalls = [
  {
    method: 'streams.create',
    params: { id: 'heart', name: 'Heart' }
  },
  {
    method: 'events.create',
    params: { time: 1385046854.282, streamIds: ['heart'], type: 'frequency/bpm', content: 90 },
    handleResult: handleResult
  },
  {
    method: 'events.create',
    params: { time: 1385046854.283, streamIds: ['heart'], type: 'frequency/bpm', content: 120 },
    handleResult: handleResult
  }
]

try {
  const result = await connection.api(apiCalls, progress)
} catch (e) {
  // handle error
}
```

#### Timeout and cancellation

By default a request waits as long as the runtime lets it: a server that accepts the connection and never answers leaves the call pending (about 300 s on Node). Set a timeout or pass an `AbortSignal`, for the whole connection or for one call:

```js
// every request of this connection (and of its `connection.service`)
connection.options.timeoutMs = 30000; // 0 (the default): no timeout
connection.options.signal = appShutdown.signal; // null (the default): none

// one call: a last `{ signal, timeoutMs }` argument
const controller = new AbortController();
const events = await connection.apiOne('events.get', { limit: 100 }, 'events', { signal: controller.signal, timeoutMs: 5000 });

try {
  await connection.accessInfo();
} catch (e) {
  if (e instanceof pryv.TimeoutError) { /* e.name === 'TimeoutError', e.timeoutMs */ }
  else if (e.name === 'AbortError') { /* cancelled (or your own abort reason) */ }
}
```

- The timeout covers the response headers and the body, so a body that stalls is cut too. In `api()` it applies to each HTTP request (each chunk of `options.chunkSize` calls); in `getEventsStreamed()` to the whole stream, so pick one that fits the volume, or pass `{ timeoutMs: 0 }` to turn the connection's off for that call.
- A call's `timeoutMs` replaces the connection's (0 turns it off, null or absent keeps the connection's); the connection's and the call's signals both apply. A cancelled call rejects with the signal's reason (a `DOMException` named `AbortError` by default).
- The last argument is taken by `api`, `apiOne`, `get`, `post`, `accessInfo`, `getEventsStreamed`, `getLatestByContent`, `addPointsToHFEvent` and the `createEventWith…` methods; the other methods use the connection's options.
- A `pryv.Service` takes the same options as its third argument (`new pryv.Service(serviceInfoUrl, customizations, { timeoutMs })`, then `service.options`); they apply to service info, assets, sign-in, MFA, registration, access requests with their polling and the credential hand-off, and a connection the service creates (`login`, `connectFromKey`) starts with them. `pryv.SharedSecrets.retrieve(apiEndpoint, key, { timeoutMs, signal })` as well.


### Get events streamed

When `events.get` will provide a large result set, it is recommended to use a method that streams the result instead of the batch API call.

`pryv.Connection.getEventsStreamed()` parses the response JSON as soon as data is available and calls the `forEachEvent` callback for each event object. The callback may be async (return a promise): the call then resolves once every callback has settled, and rejects with the first failure.

The callback is meant to store the events data, as the function does not return the API call result, which could overflow memory in case of JSON deserialization of a very large data set. Instead, the function returns an events count and possibly event deletions count as well as the [common metadata](https://api.pryv.com/reference/#common-metadata).

#### Example

```js
const now = (new Date()).getTime() / 1000;
const queryParams = { fromTime: 0, toTime: now, limit: 10000};
const events = [];
function forEachEvent(event) {
  events.push(event);
}

try {
  const result = await connection.getEventsStreamed(queryParams, forEachEvent);
} catch (e) {
  // handle error
}
```

`result`:

```js
{
  eventsCount: 10000,
  meta:
  {
      apiVersion: '1.4.26',
      serverTime: 1580728336.864,
      serial: '2019061301'
  }
}
```

#### Example including deletions

```js
const now = (new Date()).getTime() / 1000;
const queryParams = { fromTime: 0, toTime: now, includeDeletions: true, modifiedSince: 0};
const events = [];
function forEachEvent(event) {
  events.push(event);
  // events with `deleted` or/and `trashed` properties can be tracked here
}

try {
  const result = await connection.getEventsStreamed(queryParams, forEachEvent);
} catch (e) {
  // handle error
}
```

`result`:

```js
{
  eventDeletionsCount: 150,
  eventsCount: 10000,
  meta:
  {
      apiVersion: '1.4.26',
      serverTime: 1580728336.864,
      serial: '2019061301'
  }
}
```


### Events with attachments

You can create an event with an attachment in a single API call.

#### Node.js

```js
const filePath = './test/my_image.png';
const result = await connection.createEventWithFile({
  type: 'picture/attached',
  streamIds: ['data']
}, filePath);
```

Or from a `Buffer`:

```js
const filePath = './test/my_image.png';
const bufferData = fs.readFileSync(filePath);

const result = await connection.createEventWithFileFromBuffer({
  type: 'picture/attached',
  streamIds: ['data']
}, bufferData, 'my_image.png' /* ← filename */);
```

#### Browser

From an `<input>`:

```html
<input type="file" id="file-upload"><button onClick='uploadFile()'>Save Value</button>

<script>
  var formData = new FormData();
  formData.append('file0', document.getElementById('create-file').files[0]) ;

  connection.createEventWithFormData({
    type: 'file/attached',
    streamIds: ['test']
  }, formData).then(function (res, err) {
    // handle result
  });
</script>
```

Programmatically created content:

```js
var formData = new FormData();
var blob = new Blob(['Hello'], { type: "text/txt" });
formData.append("file", blob);

connect.createEventWithFormData({
  type: 'file/attached',
  streamIds: ['data']
}, formData).then(function (res, err) {
  // handle result
});

// Alternative with a filename

connect.createEventWithFileFromBuffer({
  type: 'file/attached',
  streamIds: ['data']
}, blob /* ← here we can directly use the blob*/, 'filename.txt').then(function (res, err) {
  // handle result
});
```


### High Frequency (HF) events

[API reference](https://api.pryv.com/reference/#hf-events)

```js
function generateSeries() {
  const series = [];
  for (let t = 0; t < 100000, t++) { // t will be the deltaTime in seconds
    series.push([t, Math.sin(t/1000)]);
  }
  return series;
}
const pointsA = generateSeries();
const pointsB = generateSeries();

function postHFData(points) { // must return a Promise
   return async function (result) { // will be called each time an HF event is created
    return await connection.addPointsToHFEvent(result.event.id, ['deltaTime', 'value'], points);
  }
}

const apiCalls = [
  {
    method: 'streams.create',
    params: { id: 'signal1', name: 'Signal1' }
  },
  {
    method: 'streams.create',
    params: { id: 'signal2', name: 'Signal2' }
  },
  {
    method: 'events.create',
    params: { streamIds: ['signal1'], type: 'series:frequency/bpm' },
    handleResult: postHFData(pointsA)
  },
  {
    method: 'events.create',
    params: { streamIds: ['signal2'], type: 'series:frequency/bpm' },
    handleResult: postHFData(pointsB)
  }
];

try {
  const result = await connection.api(apiCalls);
} catch (e) {
  // handle error
}
```


### Service information and assets

Each Pryv.io platform is considered a "service"; for example **Pryv Lab**, which is deployed on the **pryv.me** domain.
It is described by a **service information** settings object (see the [service info API reference](https://api.pryv.com/reference/#service-info)).

`pryv.Service` exposes tools to interact with Pryv.io at the "platform" level.

#### Initializing with a service info URL

```js
const service = new pryv.Service('https://reg.pryv.me/service/info');
```

#### Initializing with a service info settings object

Service information properties can be overridden, which can be useful to test new designs on production platforms.

```js
const serviceInfoUrl = 'https://reg.pryv.me/service/info';
const overrides = {
  name: 'Pryv Lab 2',
  assets: {
    definitions: 'https://pryv.github.io/assets-pryv.me/index.json'
  }
}
const service = new pryv.Service(serviceInfoUrl, overrides);
```

#### Methods

- `service.info()` returns the service information in a Promise
  ```js
  // get the name of the platform
  const serviceName = await service.info().name
  ```
- `service.infoSync()` returns the cached service info; requires `service.info()` to be called beforehand
- `service.apiEndpointFor(username, token)` returns the corresponding API endpoint for the provided credentials (`token` is optional)


### `pryv.Browser` & visual assets

#### Retrieving the service info from a query parameter

A single web app might need to run on different Pryv.io platforms (this is the case of most Pryv.io example apps).

The Pryv.io platform can be specified by passing the service information URL in a query parameter `pryvServiceInfoUrl` (as per the [Pryv app guidelines](https://api.pryv.com/guides/app-guidelines/)), which can be extracted with `pryv.Browser.serviceInfoFromUrl()`.

For example: `https://api.pryv.com/app-web-access/?pryvServiceInfoUrl=https://reg.pryv.me/service/info`

```js
let defaultServiceInfoUrl = 'https://reg.pryv.me/service/info';
// if present, override serviceInfoURL from query param `pryvServiceInfoUrl`
serviceInfoUrl = pryv.Browser.serviceInfoFromUrl() || defaultServiceInfoUrl;

(async function () {
	var service = await pryv.Auth.setupAuth(authSettings, serviceInfoUrl, serviceCustomizations);
})();
```

**Security.** The parameter lets whoever wrote the link choose the platform the person signs in to, its sign-in page and its stylesheet. An app serving known platforms should accept only these:

```js
serviceInfoUrl = pryv.Browser.serviceInfoFromUrl(null, {
  allowedServiceInfoUrls: ['https://reg.pryv.me/service/info']
}) || defaultServiceInfoUrl;
```

A value that is not an absolute http(s) URL, or not in the list (exact match, once normalised), is ignored (`undefined`).

A sign-in is remembered for the service information URL it was made with: under another one the app starts signed out, see [Stored sign-in and the platform](#stored-sign-in-and-the-platform).

#### Visual assets

The HTML of the sign-in button comes from the service: the default button keeps its structure (`div span p br b i strong em small img a button`), the attributes `class title alt role dir lang style width height aria-*`, ids starting with `pryv-access-btn` and absolute http(s) image sources; every other attribute is dropped, every other element with its content (scripts, SVG, forms, embedded content), with a warning in the console. It must hold an element with id `pryv-access-btn-text`, else the built-in button is shown. A custom button must not write `loginButtonGetHTML()` with `innerHTML`. The stylesheet of the service styles the page that embeds the button.

To customize visual assets, please refer to the [pryv.me assets repository](https://github.com/pryv/assets-pryv.me). For example, see [how to customize the sign-in button](https://github.com/pryv/assets-pryv.me/tree/master/lib-js/).

`(await service.assets()).setAllDefaults()` loads the `css` and `favicon` properties of assets definitions:

```js
(async function () {
  const service = await pryv.Auth.setupAuth(authSettings, serviceInfoUrl);
  (await service.assets()).setAllDefaults(); // will load the default favicon and CSS for this platform
})();
```


### Customize the authentication process

You can customize the authentication process ([API reference](https://api.pryv.com/reference/#authenticate-your-app)) at different levels:

- Using a custom login button
- Using a custom UI, including the flow of [app-web-user-account](https://github.com/pryv/app-web-user-account)

#### Using a custom login button

You will need to implement a class that instanciates an [AuthController](src/Auth/AuthController.js) object and implements a few methods. We will go through this guide using the Browser's default [login button](src/Browser/LoginButton.js) provided with this library as example.

##### Initialization

You should provide auth settings (see [obtaining a `pryv.Connection`](#within-a-webpage-with-a-login-button)) and an instance of [pryv.Service](src/Service.js) at initialization. As this phase might contain asynchronous calls, we like to split it between the constructor and an `async init()` function. In particular, you will need to instanciate an [AuthController](src/Auth/AuthController.js) object.

```js
constructor(authSettings, service) {
  this.authSettings = authSettings;
  this.service = service;
  this.serviceInfo = service.infoSync();
}

async init () {
  // initialize button visuals
  // ...

  // set cookie key for authorization data - browser only
  this._cookieKey = 'pryv-libjs-' + this.authSettings.authRequest.requestingAppId;

  // initialize controller
  this.auth = new AuthController(this.authSettings, this.service, this);
  await this.auth.init();
}
```

##### Authorization data

At initialization, the [AuthController](src/Auth/AuthController.js) will attempt to fetch persisted authorization credentials, using `LoginButton.getAuthorizationData()`. In the browser, we are using a client-side cookie. For other frameworks, use an appropriate secure storage.

```js
getAuthorizationData () {
  return Cookies.get(this._cookieKey);
}
```

A button that stores the sign-in itself adds `platform: this.auth.platform` to it (as below): the controller uses, changes and forgets stored data of its own platform only. Without it, the stored sign-in is not used on any page whose address names a platform (`pryvServiceInfoUrl`). The three storage methods are synchronous.

##### Authentication lifecycle

The [authentication process](https://api.pryv.com/reference/#authenticate-your-app) implementation on the frontend can go through the following states:

1. `LOADING`: while the visual assets are loading
2. `INITIALIZED`: visuals assets are loaded, or right after `REFUSED` (the button is back to its sign-in state). When a stored sign-in was not used, it carries a `reasonId`: `'MISSING_PERMISSIONS'` (with `missingPermissions`) or `'STORED_ACCESS_REFUSED'`, see [Stored sign-in and the requested permissions](#stored-sign-in-and-the-requested-permissions)
3. `NEED_SIGNIN`: from the response of the [auth request](https://api.pryv.com/reference/#auth-request) through [polling](https://api.pryv.com/reference/#poll-request)
4. `AUTHORIZED`: When [polling](https://api.pryv.com/reference/#poll-request) concludes with **Result: Accepted**
5. `REFUSED`: when [polling](https://api.pryv.com/reference/#poll-request) concludes with **Result: Refused**; carries the auth page's `reasonId` (e.g. `'REFUSED_BY_USER'`, or `'REFUSED_MANDATORY_CONSENT'` when a mandatory consent was declined), its `message` and `serviceInfo`, and is followed by `INITIALIZED`. A refused account switch returns to the previous account instead (see `SWITCHING`)
6. `SIGNOUT`: with the account menu, when the user confirms "Log out", just before the client-side authorization credentials are deleted. With `menu: false`, on the click itself, before the "Log out?" question: if the user cancels, the controller re-initializes from the stored credentials (`LOADING` then `AUTHORIZED`)
7. `SWITCHING`: an account switch started (`{ from, to }`, `to` is `null` when the account is chosen in the sign-in popup); followed by `AUTHORIZED` for the new account, or for the previous one when the switch sign-in is refused. Listeners that ignore it see the usual `NEED_SIGNIN` then `AUTHORIZED` sequence
8. `ERROR`: see message for more information

You will need to provide a function to react depending on the state. The states `NEED_SIGNIN` and `AUTHORIZED` carry the same properties as the [auth process polling responses](https://api.pryv.com/reference/#poll-request), except that an `AUTHORIZED` reached through the popup hands the app `{ status, id, key, serviceInfo?, cmcInvites?, delegation? }` (credentials through `connectFromKey(key)`). `LOADING` and `SIGNOUT` only have `status`; `INITIALIZED` has `serviceInfo`, and `reasonId` / `missingPermissions` as described below. The `ERROR` state carries a `message` property, and an `error` (with an `id` such as `'unexpected-auth-return'` when available); a click on the button in `ERROR` starts over.

```js
async onStateChange (state) {
  switch (state.status) {
    case AuthStates.LOADING:
      this.text = getLoadingMessage(this);
      break;
    case AuthStates.INITIALIZED:
      this.text = getInitializedMessage(this, this.serviceInfo.name);
      break;
    case AuthStates.NEED_SIGNIN:
      const loginUrl = state.authUrl || state.url; // .url is deprecated
      if (!/^https?:\/\//i.test(loginUrl)) throw new Error('Invalid auth URL'); // it comes from the service
      if (this.authSettings.authRequest.returnURL) { // open on same page (no Popup)
        location.href = loginUrl;
        return;
      } else {
        startLoginScreen(this, loginUrl);
      }
      break;
    case AuthStates.AUTHORIZED:
      this.text = state.username;
      this.saveAuthorizationData({
        apiEndpoint: state.apiEndpoint,
        username: state.username,
        platform: this.auth.platform // not used under another platform
      });
      break;
    case AuthStates.SIGNOUT:
      // Emitted by auth.signOut() after the user confirmed in showMenu()
      // (below); the controller clears the credentials itself.
      break;
    case AuthStates.ERROR:
      this.text = getErrorMessage(this, state.message);
      break;
    default:
      console.log('WARNING Unhandled state for Login: ' + state.status);
  }
  if (this.loginButtonText) {
    this.loginButtonText.textContent = this.text; // never innerHTML: the text holds the service name and messages
  }
}
```

##### Stored sign-in and the requested permissions

On page load, a stored sign-in is used only when its access still serves the app. When `authRequest.requestedPermissions` asks for stream permissions, the controller checks the stored access with one `access-info` call (no call when no sign-in is stored or no stream permission is requested):

- **Covered**: signed in (`AUTHORIZED`), as before. A requested permission is covered by a permission of the access on the same `streamId`, or on `'*'`, with at least the requested level: `read` < `contribute` < `manage`; `create-only` is covered by `create-only`, `contribute` and `manage` (not by `read`); a requested `none` needs nothing. Feature permissions are ignored on both sides, and a personal access covers everything. A permission on a parent stream does **not** cover a child stream: stream ids are compared as they are, except for the local store prefix (`:local:diary` and `diary` are the same stream, as the core stores it). This does not make the app ask on every page load: on the new sign-in, the auth page finds the app access does not match the request exactly and updates it to the requested permissions.
- **Not covered** (the app requests more than the stored access allows, for example after adding a stream): not signed in. The state is `INITIALIZED` with `reasonId: 'MISSING_PERMISSIONS'` and `missingPermissions` (the uncovered requested permissions), so a click on the button asks for the access again; the auth page then updates the app access in place. The stored sign-in is kept until the next sign-in replaces it, and nothing is deleted on the server.
- **Token refused** (`invalid-access-token`, `forbidden`): not signed in, `reasonId: 'STORED_ACCESS_REFUSED'`; the account stays remembered, marked unavailable.
- **Any other failure** (network error, server error): signed in as before, so starting offline does not sign the person out.

Two cases sign in even when the access does not cover the request, because asking again cannot help; the `AUTHORIZED` state then carries `missingPermissions`:

- **Account delegation**: the access works through account delegation (`accessInfo().delegation.isDelegatedAccess`, for example a parent acting for a child). This is a choice: such an access is not asked for again automatically. The app may offer it (the sign-in button, or `addAccount()`) after reading `missingPermissions`.
- **Already asked for this request**: every sign-in through the auth request stores, with the account, a fingerprint of the requested permissions it was made for (`permissionsFingerprint`: the `streamId` + `level` pairs, in any order; feature permissions and names are ignored). When the stored fingerprint is the one of the current request, the access was already asked for these permissions and still does not cover them (an older core, an update the core refused): signing in prevents a sign-in loop. A sign-in stored without a fingerprint (by an earlier version) or for another request is asked again once.

The return of a sign-in by redirection (`returnURL`) is not checked: the stored sign-in is used as before while the return replaces it. A custom button reports such a return with `hasAuthReturn()` (the default button does).

An app that starts the auth request by itself on `INITIALIZED` (rather than waiting for a click) should check `reasonId` first: a person who refuses the new permissions is otherwise asked again on every page load, as nothing is stored on a refusal.

An account switch that needs no sign-in (`switchTo`) also carries `missingPermissions` when the access does not cover the request (it is not blocked). The rule is available to the app as `pryv.Auth.missingPermissions(requestedPermissions, accessInfo)` and `authController.missingPermissions(accessInfo)`, both returning the uncovered requested permissions (an empty array when covered).

##### Button actions

The button actions should be handled by the [AuthController](src/Auth/AuthController.js) in the following way:

```js
// LoginButton.js
onClick () {
  this.auth.handleClick();
}

// Optional: called on a click once signed in. Ask in your own dialog (never
// window.confirm), then log out through the controller. Return false to get
// the SIGNOUT state on the click instead.
showMenu () {
  myDialog.open({ onLogout: () => this.auth.signOut() });
  return true;
}
```

```js
// AuthController.js
async handleClick () {
  if (isAuthorized.call(this)) {
    // a button implementing showMenu() opens its menu (logout through auth.signOut())
    if (typeof this.loginButton?.showMenu === 'function' && this.loginButton.showMenu() !== false) return;
    this.state = { status: AuthStates.SIGNOUT };
  } else if (isInitialized.call(this)) {
    this.startAuthRequest();
  } else if (isNeedSignIn.call(this)) {
    // reopen popup
    this.state = this.state;
  } else {
    console.log('Unhandled action in "handleClick()" for status:', this.state.status);
  }
}
```

##### Account menu

Clicking the default button once signed in opens a small account menu: the signed-in username, the service and the app id, **Manage my account** (opens the platform's account app in a new tab) and **Log out**. `SIGNOUT` is emitted once, when "Log out" is chosen.

- `authSettings.menu: false` restores the previous flow: `SIGNOUT` on click, then a plain "Log out?" confirmation (a built-in dialog, no longer `window.confirm()`), which forgets every remembered account (the menu's "Log out" forgets the active one only).
- `authSettings.menu: { hide: ['account', 'info'] }` (or `{ account: false }`) hides entries: `'logout'`, `'account'`, `'switch'`, `'info'`.
- `authSettings.accountUrl` sets the account app root. Otherwise it is the service's `account` (`service/info`), then the auth page URL of the last sign-in without its trailing `/auth`; when none is known, "Manage my account" is not shown.
- The menu uses the `.pryv-menu*` CSS classes, which a service's button stylesheet can override; its texts come from the button messages (`MENU_TITLE`, `LOGOUT`, `MANAGE_ACCOUNT`, `APP`, `CLOSE`).
- The signed-out button reads `LOGIN_LABEL`, a format where `{LOGIN}` is the `LOGIN` message and `{serviceName}` the platform's name; default `{LOGIN}: {serviceName}` ("Signin: Pryv Lab"). A service sets it per language in its button messages, e.g. `"LOGIN_LABEL": { "en": "{LOGIN} with {serviceName}", "fr": "{LOGIN} avec {serviceName}" }`; a language it does not define uses its English format.

The controller exposes the same actions: `auth.signOut()`, `auth.openAccountApp()` and `auth.accountUrl()`. A custom button may implement `showMenu()` to show its own menu (return `false` to fall back to `SIGNOUT`).

##### Several accounts and account switching

The button remembers the accounts signed in on the app (at most `authSettings.maxProfiles`, default 5; the least recently used is forgotten first). The default button keeps the active account in its usual cookie (`pryv-libjs-<appId>`, `apiEndpoint` + `username`, removed when no account is active) and the remembered accounts in a second one (`pryv-libjs-<appId>-profiles`), so a version without account switching never reads the list as a signed-in account. `getAuthorizationData()` returns both merged (`profiles` next to the active account); a custom button stores that object as it is.

- The menu lists them under "Use this app for". Choosing one activates it without a sign-in when its access is still valid (checked with `access-info`); an access that was revoked (for example by the end of an account delegation) is marked "no longer available" and asked for again through the sign-in popup.
- On platforms with account delegation (`features.delegation` in `service/info`), "Another account..." runs the auth request again with `actAs: 'allow'`: after signing in, the popup asks whom the access is for (the user's own account or an account they control). An access granted for a controlled account is shown as `kim (via parent)`, and the menu offers "Switch back to parent". The app receives an access on the controlled account, never the delegate's own credentials; `connection.accessInfo().delegation` tells it so authoritatively.
- "Log out" logs out of the active account and keeps the others (no account is signed in afterwards); "Log out of all accounts", shown when several are remembered, forgets them all.
- `authSettings.authRequest.actAs`: `'allow'` (the server default: the popup may offer the accounts the user controls), `'deny'` (never), or a username to preselect. An app that supplies its own fixed access `token` and lets users switch accounts ends up with the same token value on several accounts; use `actAs: 'deny'` to avoid it.

A switch that needs no sign-in, and the return to the previous account after a switch that did not complete, end in an `AUTHORIZED` state without a `key`: like the sign-in from stored credentials on page load, it carries the stored `username` and `apiEndpoint`.

Controller API: `auth.switchTo(username)` (`null`: the user's own account), `auth.addAccount()`, `auth.profiles()` (`[{ username, actingAs?, active, available }]`), `auth.currentProfile()` and `auth.signOut({ all: true })`.

##### Cookie scope

The default button's cookies (`pryv-libjs-<appId>` and `pryv-libjs-<appId>-profiles`) are written for the whole site (`path=/`), for the exact host (no `Domain`, so subdomains do not receive them), with `SameSite=Strict` and, on https pages, `Secure`. The app can therefore be opened on any of its routes, and "Log out" signs out on all of them.

- `authSettings.cookiePath` (default `'/'`) scopes them to a sub-path. To keep two deployments with the same app id on one host from sharing the sign-in, give **each** its own sub-path (`'/prod/'` and `'/staging/'`): a cookie written for `/` is sent to every path, is the one read there, and is removed by the other deployment's next sign-in or log out.
- `pryv.Browser.CookieUtils` uses the same defaults; `set(key, value, expireInDays, { path, secure, sameSite, domain })` and `del(key, { path, domain })` override them (browsers refuse `sameSite: 'None'` without `secure`). `get(key)` returns `undefined` for a value it cannot read.
- Versions up to 3.16 wrote the cookies for the path of the page they ran on, and for every subdomain. `set()` and `del()` remove those copies on the current page's path and its parents. A copy left on another route by an older version is removed the next time the app runs on that route; until then, a log out performed elsewhere does not reach it.

##### Stored sign-in and the platform

The stored sign-in names its platform: the service information URL given to `setupAuth()` (or to `new Service()`), available as `auth.platform`. The controller uses, lists, changes and forgets it only under that same URL, so a link naming another platform neither restores nor touches it.

- The URL is compared once normalised, without its fragment: path, trailing slash and query count. Another spelling of the same platform has its own stored sign-in. Nothing in the service information itself is compared, as another platform can claim any of it. An app whose URL changes asks its users to sign in once.
- One platform is remembered per app id: completing a sign-in under another one replaces it.
- A sign-in stored by a version before 3.20, or by a custom button that does not store `platform`, names none. It is kept, and used except on a page whose address names a platform (`pryvServiceInfoUrl` anywhere in it). An app that lets a link choose the platform by another means, or removes the parameter before `setupAuth()`, uses it in every case.
- A sign-in by redirection is completed only under the platform that started it.
- Service information given inline (no URL) is the app's own: it is told apart by its `access`, which protects nothing if the app builds it from untrusted input.
- The three storage methods of a custom button are covered as soon as its data holds `platform`. Credentials an app keeps elsewhere are not.

##### Custom button usage

You must then provide this class as follows:

```js
let service = await pryv.Auth.setupAuth(
  authSettings, // See https://github.com/pryv/lib-js#within-a-webpage-with-a-login-button
  serviceInfoUrl,
  serviceCustomizations,
  MyLoginButton,
);
```

You will find a working example [here](https://github.com/pryv/lib-js/blob/master/examples/custom-login-button.html), and try it running [there](https://api.pryv.com/lib-js/examples/custom-login-button.html). To run these examples locally, see below.

For a more advanced scenario, you can check the default button implementation in [`./src/Browser/LoginButton.js`](/src/Browser/LoginButton.js).

#### Redirect user to the authentication page

There is a possibility that you would like to register the user in another page. You can find an example [here](https://github.com/pryv/lib-js/blob/master/examples/auth-with-redirection.html), and try it running [there](https://api.pryv.com/lib-js/examples/auth-with-redirection.html). Again, to run these examples locally, see below.

Set `authRequest.returnURL`: `'self#'` always redirects and comes back to the current page, `'auto#'` (the default) opens a popup on desktop and redirects on a phone or tablet, and a URL always redirects and comes back to that URL. Before leaving, the button keeps the auth request it started in `sessionStorage`; on the way back it finishes only that request, in the same tab and on the same origin, and any other return ends in `ERROR` with `error.id` `'unexpected-auth-return'` (or keeps the account the page is already signed in to). If your app starts the auth request itself (`Service.startAccessRequest`) and comes back to a page with the button, finish the sign-in yourself: poll the `poll` URL the request returned with `Service.pollAccessRequest(pollUrl)`. `Service.connectFromKey(key)` reaches the right core only within the page load (or Node process) that started the request, or after the button finished a redirect sign-in it started; after your own redirect (the page reloads) on a multi-core platform, pass the poll URL instead, since a key alone may reach a core that does not hold the request.

#### Poll proof of the auth request

The key of an auth request travels in URLs: the auth page address, the return URL, and the logs and browser history that keep them. On its own, the key used to be enough to poll the request and collect the access it grants. With a poll proof (as in OAuth PKCE, RFC 7636 `S256`), the app keeps a random verifier and sends only its SHA-256 (`pollChallenge`) with the request; a core that supports it answers with `pollChallengeMethod: 'S256'`, and then delivers the granted access (the token, the token-bearing `apiEndpoint` or the one-time hand-off key) only to a poll that shows the verifier in the `Pryv-Poll-Verifier` request header. The verifier is never put in a URL, never reaches the auth page, and the core keeps only its hash. A poll without it gets `{ status: 'ACCEPTED', pollChallengeMethod: 'S256' }` and no credential; a wrong one gets HTTP 401 `invalid-poll-verifier`. A core that does not support it ignores the challenge, answers without the echo, and the request works as before (the library then sends no header).

- **Sign-in button and `AuthController` (popup and redirect): on by default.** The verifier stays in the page: in memory for the popup, and in `sessionStorage` with the pending request across a redirect (the same tab and origin, cleared on return). It is never part of a state handed to `onStateChange`, nor of the stored sign-in. Opt out with `authRequest.pollProof: 'none'` (a setting of this library, never sent). Web Crypto is needed, so a page served over plain `http` (other than `localhost`) sends no challenge, and a core that requires one (`access.requirePollChallenge`) refuses its sign-in with `poll-challenge-required`. An `authRequest.pollChallenge` set by the app is never sent by the button (it could not show the matching verifier); use `Service.startAccessRequest` for your own challenge.
- **`Service.startAccessRequest(authRequest, { pollProof: true })`: opt in.** When the core stored the challenge, the returned object carries `pollChallengeMethod: 'S256'` and `pollVerifier`. Keep the verifier secret, like a password for this one request.
- **Polling and connecting.** `service.pollAccessRequest(keyOrPollUrl, { pollVerifier })`, `service.connectFromKey(key, { pollVerifier })` and `pryv.connectFromKey(key, serviceInfoUrl, customizations, { pollVerifier })` send the verifier given, else the one kept in this process for that request (started by `startAccessRequest` or by the button in this page), else none. An accepted request whose credentials were withheld throws a `PryvError` with id `poll-verifier-required` (`pryv.ERRORS.POLL_VERIFIER_REQUIRED`), never an `ACCEPTED` body without credentials.
- **Where the verifier goes.** For a request started in this process, the verifier is sent only to the poll URL the server issued for it: polling another URL that carries its key throws `poll-url-mismatch` (`pryv.ERRORS.POLL_URL_MISMATCH`) and sends nothing. The library cannot check a URL it never saw, so **never combine `pollVerifier` with a poll URL read from a return address** (`pryvPoll` in a URL can be set by a crafted link and point at another host, which would then receive the verifier and collect the access): pass the key, or the `poll` URL you kept from `startAccessRequest`.

**Collecting in another process.** The verifier is kept only in the process (or page) that started the request. If a page hands `state.key` to its backend to call `connectFromKey(key)` there, that call gets `poll-verifier-required`: pass the verifier along (`startAccessRequest` with `{ pollProof: true }` gives it to you), or set `authRequest.pollProof: 'none'` for that flow. (With the default credential hand-off, the page usually redeemed the one-time secret already, so this pattern rarely worked anyway.) A platform can require a challenge on every request; it then refuses one without it with `poll-challenge-required` (`pryv.ERRORS.POLL_CHALLENGE_REQUIRED`), and says so in its service info (`features.accessRequestPollChallenge.required`).

What it does not protect against: code running in the app page itself (it can read the verifier), a compromised auth page, or a request started by someone else that the user is lured into approving.


### Running examples locally

You can find HTML examples in the [`./examples`](https://github.com/pryv/lib-js/blob/master/examples) directory. You can run them in two ways:

1. With [backloop.dev](https://backloop.dev), which allows to run local code with a valid SSL certificate (you must have run `just build` beforehand):
   ```
   just serve
   ```
   then open the desired example page (e.g. [https://l.backloop.dev:9443/examples/auth.html](https://l.backloop.dev:9443/examples/auth.html)
2. As a simple HTML file, passing service information as JSON to avoid CORS issues


## Contributing

### Installation

Prerequisites: [Node.js](https://nodejs.org/en/download/) 16, [just](https://github.com/casey/just#installation)

Then:
1. `just setup-dev-env`
2. `just install` to install node modules
3. `just build` for the initial webpack build

Running `just` with no argument displays the available commands (defined in `justfile`).

### Dev environment basics

The project is structured as a monorepo with components (a.k.a. workspaces in NPM), each component defining its `package.json`, tests, etc. in `components/`:
- `pryv`: the library
- `pryv-socket.io`: Socket.IO add-on
- `pryv-monitor`: Monitor add-on
- `pryv-cmc`: CMC (Cross-account Messaging & Consent) client helpers
- `pryv-encryption`: client-side event encryption/decryption add-on
- `pryv-aggregate`: read-only aggregation of events across accounts (experimental)



The code follows the [Semi-Standard](https://github.com/standard/semistandard) style.

### Building for the browser

```
just build[-watch]
```
to build the library, add-ons and examples into `dist/`, and the browser tests into `test-browser/`

### Testing

#### Node.js

```
just test <component> [...params]
```
- `component` is an existing component's name, or `all` to run tests on all components
- Extra parameters at the end are passed on to [Mocha](https://mochajs.org/) (default settings are defined in `.mocharc.js` files)
- Replace `test` with `test-debug`, `test-cover` for common presets

By default, tests are run against Pryv Lab with service information URL `https://reg.pryv.me/service/info`.

To run the tests against another Pryv.io platform, set the `TEST_PRYVLIB_SERVICEINFO_URL` environment variable; for example:

```bash
TEST_PRYVLIB_SERVICEINFO_URL="https://reg.${DOMAIN}/service/info" just test all
```

To run the tests against _in-development_ API server components (e.g. open-source or Entreprise), set `TEST_PRYVLIB_DNSLESS_URL`; for example:

```bash
TEST_PRYVLIB_DNSLESS_URL="http://l.backloop.dev:3000/" just test all
```

#### Browser

Assuming browser files have been built (see above):
```
just test-browser
```
to run the tests in a browser window.

- Update on CDN: After running **setup** and **build** scripts, run `npm run gh-pages ${COMMIT_MESSAGE}`. If this fails, run `npm run clear` to rebuild a fresh `dist/` folder

### Publishing

Assuming browser files are built and everything is up-to-date, including the READMEs and [changelog](https://github.com/pryv/lib-js/blob/master/CHANGELOG.md):

```
just version <version>
```
to update the version number of the lib and add-ons in lockstep. This only edits the `package.json` files — **commit and tag manually**:

```
git commit -am "<version>"
git tag -a <version> -m "<version>"
git push && git push --tags
```

Tags are bare version numbers (e.g. `3.6.0`, no `v` prefix); every npm publish must have a matching pushed tag so npm, `package.json` and GitHub stay cross-checkable.

```
just publish-npm
```
to publish the new versions of the lib and add-ons to NPM

```
just publish-browser
```
to commit and push the `gh-pages` branch from `dist/`, publishing the browser files to be served via CDN on `api.pryv.com/lib-js`


## [Changelog](CHANGELOG.md)


## License

[BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
