# `pryv` changelog

<!-- Format based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) -->

## [Unreleased]

### Security

- Lockfile: `ws` 8.23.1 to 8.23.4 (a transitive dependency of `socket.io-client` through `engine.io-client`), which
  fixes four denial-of-service advisories in `ws`. No change to any package's own code or ranges.

## @pryv/cmc 3.31.0 - 2026-12-29

`@pryv/cmc` 3.31.0: `reachId` (needs open-pryv.io 2.0.0-rc.114), `errorIds.RESERVED_ACCESS_NAME` and
`isReservedAccessName` with a client pre-check in the accept helpers, `listRelationships` keeps `features.reach`.
Additive. `pryv`, `@pryv/socket.io`, `@pryv/monitor` and `@pryv/encryption` are unchanged at 3.26.0,
`@pryv/delegation` at 3.24.0.

### Added

- **`@pryv/cmc` `reachId(conn, relationshipEventId)`: the reach ids of one relationship** (open-pryv.io
  2.0.0-rc.114, `cmc.reachId`). On the requesting account, names a relationship by its record event id (the
  `relationshipEventId` of `listRelationships`) and resolves `{ id, scope, reach, sameCore }`, the roster id and
  scope `cmc.reachRoster` gives for it, to hand to a tool that reaches it. Any access that reads the record may call
  it; `relationshipReach` is not needed. Resolves `null` on the core's one refusal (404 `unknown-resource`: no such
  record, not readable by the access, a membership, or no reach). Throws `CmcError` `cmc-reach-disabled` or
  `cmc-reach-rate-limited` (the wait on `err.cause.innerObject.data.retryAfterSeconds`); other errors as is, among
  them `invalid-method` from an older core. Typings: `reachId`, `CmcReachIdEntry`. Additive.
- **`@pryv/cmc` `errorIds.RESERVED_ACCESS_NAME` (`'cmc-reserved-access-name'`) and `isReservedAccessName(name)`**
  (server-side, open-pryv.io 2.0.0-rc.115). The server refuses, with 400 `invalid-operation` and
  this `data.id`, the access names it gives a relationship's accesses (any `cmc-back-channel-...`, any
  `cmc:<x>:<y>@<z>` / `cmc-member:<x>:<y>@<z>`) on `accesses.create`, an `accesses.update` changing the name, an
  accept's `accessName` and an access request's `cmcInvites[].accessName`, for every token. `acceptInvite`,
  `acceptMembership` and `requestAcceptUrl` given such an `accessName` now throw `CmcError`
  `cmc-reserved-access-name` before anything is read or written; another name is sent as before. The README and
  the typings (`pryv`'s `AuthRequestCmcInvite.accessName` too) document it, and the absent-resource answers the same
  release gives an access that cannot read a relationship record (404 `unknown-resource`) or its channel streams
  (400 `unknown-referenced-resource`, 404 on `streams.update`) where older cores answered 403 `forbidden`. No helper
  read that 403.

### Fixed

- **`@pryv/cmc` `listRelationships`: `features.reach` is kept.** The record's `features` were read as
  `{ chat, systemMessaging }` only, so an app could not see which relationships have reach before calling
  `reachId`. Now `{ chat, systemMessaging, reach }`, `reach` false on a record written before reach existed.

### Security

- Dev dependencies: the lockfile takes `parse5` 8.1.1 (under `jsdom`, GHSA-wp8c-jm64-5g84, high) and `semver`
  6.3.2 / 7.8.6 (under Babel, ESLint plugins and `c8`, GHSA-rfgr-cjwv-66j6, moderate), all within the declared
  ranges. Test and build tooling only, no package change, nothing shipped is affected. `npm audit`: 0.

## @pryv/cmc 3.30.1 - 2026-12-28

`@pryv/cmc` 3.30.1: `acceptInvite` takes the offer already read (`opts.offer`) and declares `opts.pryv`; the result's
`features` and the completion-poll errors documented. Additive, no server change needed. `pryv`, `@pryv/socket.io`,
`@pryv/monitor` and `@pryv/encryption` are unchanged at 3.26.0, `@pryv/delegation` at 3.24.0.

### Added

- **`@pryv/cmc` `acceptInvite` `opts.offer`: accept an offer already read.** Pass the object `readOffer` returned and
  the offer is not read a second time: the capability state, reach, membership and counterparty checks use it as
  given. A stale offer (read before the link was accepted or withdrawn) is the caller's responsibility; the server
  still enforces every check on the trigger. Without `opts.offer` the accept reads the offer as before. A value that
  is not an object is a usage error, before anything is read or written.
- **`@pryv/cmc` typings: `acceptInvite` `opts.pryv` and `opts.offer`.** `pryv` (the pryv module used for the offer
  read, the same as `readOffer`'s `opts.pryv`) was accepted at runtime but not declared, so callers had to cast. The
  offer type is now exported as `CmcOffer` (what `readOffer` resolves), and the result as `CmcAcceptInviteResult`
  (its `features` stays `any`, documented as holding `{ chat?, systemMessaging?, reach? }`).

### Changed

- **`@pryv/cmc` `acceptInvite` docs** (README and typings): the result's `features` is the offer's own
  `request.features` as the requester wrote it (often `{ chat, reach }`, no `systemMessaging`; `{}` when none), not
  the set the accept resolved. While waiting for completion, an `events.getOne` error on the trigger is thrown as is
  (the `PryvError` of `conn.apiOne`, not a `CmcError`, the server's error on `innerObject`), after the trigger was
  written. Behaviour unchanged.

## @pryv/cmc 3.30.0 - 2026-12-24

`@pryv/cmc` 3.30.0, for open-pryv.io 2.0.0-rc.112: accept an offer with relationship reach, `turnReachOff` for the
accepting side, the relationship reach error ids and typings. Additive. The package now holds its sources only (its
`files` list leaves `test/` out of the npm tarball). `pryv`, `@pryv/socket.io`, `@pryv/monitor` and `@pryv/encryption`
are unchanged at 3.26.0, `@pryv/delegation` at 3.24.0.

### Added

- **`@pryv/cmc`: accept an offer with relationship reach** (open-pryv.io 2.0.0-rc.112). `acceptInvite(conn, url, {
  scopeStreamId, features: { reach: true } })` writes `features.reach: true` on the accept trigger, beside the resolved
  `chat` / `systemMessaging`. Until now the accept carried those two only, so an offer with `request.features.reach:
  true` could not be accepted with reach through the package. Reach is sent only when the caller asks it, never taken
  from the offer: the accepting user decides. Asked on an offer that does not carry `request.features.reach: true` on
  a delegable invite (`accessType: 'app'`), on a membership, or on an offer that could not be read, it throws
  `CmcError` `cmc-reach-not-offered` (`errorIds.REACH_NOT_OFFERED`, client-side) before anything is written, where the
  server would have recorded reach false without an error. Without `opts.features` the accept is unchanged.
- **`@pryv/cmc` `turnReachOff(conn, params)`: the accepting side turns reach off.** Writes `consent/scope-update-cmc`
  with `features: { reach: false }` (and the optional `accessId` / `newPermissions`) on the relationship's collectors
  stream (`params.collectorStreamId`, or `params.scopeStreamId` with `params.peerSlug`), then waits like
  `acceptScopeUpdate` and resolves `{ updateEventId, status, reachOff: true, dataGrantAccessId, dataGrantAccessRef,
  peerNotified, deliveryFailure? }`. A trigger that ends `cmc-scope-update-reach-children-left` (reach already off on
  the grant, some reach accesses not deleted yet, retried by the core) is returned as a state with `childrenLeft` and
  `retrying: true`, not thrown; other failures throw `CmcError`. It never sends `reach: true` or another feature: reach
  comes back only through a new accept of an offer that carries it. Personal token required.
- **`@pryv/cmc` `errorIds`: the relationship reach ids.** `SCOPE_UPDATE_FEATURE_REFUSED`,
  `SCOPE_UPDATE_REACH_CHILDREN_LEFT`, `REACH_DISABLED`, `REACH_FORBIDDEN`, `REACH_UNAVAILABLE`, `REACH_SCOPE_REQUIRED`,
  `REACH_PERMISSIONS_NOT_SUBSET`, `REACH_EXPIRY_OUT_OF_RANGE`, `REACH_RATE_LIMITED` (429; with `data.reason:
  'accepting-core-cap'` and `Retry-After: 60` from 2.0.0-rc.112), `REACH_IN_FLIGHT`, `REACH_PEER_UNREACHABLE`,
  `REACH_PEER_REJECTED`, `REACH_STAMP_REFUSED` (403, `data.reason` `disabled` / `reach-off` / `too-many`),
  `REACH_STAMP_INVALID`, `STAMP_REQUIRED`, `REACH_CHILD_UPDATE_REFUSED`, and the client-side `REACH_NOT_OFFERED`. Also in
  `CmcErrorId`. Additive.
- **`@pryv/cmc` typings: `reach`** in `createInvite` `features`, `readOffer` `features`, `acceptInvite`
  `opts.features` and `RelationshipRecord.features` (as the core records it on the accept), plus `turnReachOff` and
  `CmcTurnReachOffResult`.

## 3.26.0 - 2026-12-18

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/encryption` 3.26.0 (`@pryv/delegation` 3.24.0 and `@pryv/cmc`
3.29.0 unchanged; their next releases carry the `files` lists below): `pryv` reaches the account's home core on
multi-core platforms with a path-style API, and a `Connection` on the wrong core rejects with a `wrong-core`
`PryvError`; `events.get` typings fixed; packages without their tests; `@pryv/monitor` silent at load. No API change
on the core side: works with every open-pryv.io 2.0 core (the home-core lookup needs a register answering
`cores?username=`, else the template is used as before).

### Fixed

- **`pryv`: sign-in and endpoints on a multi-core platform with a path-style API.** With `service.api` of the form
  `https://<core>/{username}/`, `Service.login()` sent the login to the core that served the service info, and
  `Service.apiEndpointFor()` built the endpoint on it, even for an account living on another core: the core answered
  `421` `wrong-core` and the call failed (or later calls hit the wrong core).
  - `apiEndpointFor()` now asks the register for the account's home core (`GET <register>cores?username=`, once per
    username and `Service`) and builds the endpoint on it; when the register gives no answer (unknown account, older
    platform, network), the template is used as before. `login()`, `mfaChallenge()`, `mfaVerify()`,
    `requestPasswordReset()`, `resetPassword()` and `createUser()`'s returned endpoint go through it, and the
    `Connection` returned by `login()` / `mfaVerify()` is on the core that answered.
  - A `421` `wrong-core` answer to those calls is retried once on the answer's `coreUrl`, only when it is an absolute
    http(s) URL (no credentials, query or fragment) and the register names that same core as the account's home:
    credentials never go to a host that only a `421` answer named. A second `421` is thrown.
  - Never a downgrade: under an `https:` template, an `http:` core (register answer or `coreUrl`) is not used.
  - The register named by the service info decides which core receives the credentials, also when
    `serviceCustomizations` override `api` but not `register`.
  - New error id `pryv.ERRORS.WRONG_CORE` (`'wrong-core'`).
  - Platforms with the username in the host name (`https://{username}.<domain>/`) are unchanged: no lookup, no retry.
- **`pryv`: a `Connection` on the wrong core gets a `wrong-core` error.** A core that does not hold the account answers
  `421` `wrong-core` without `meta`; `Connection.get()`, `post()`, `api()`, `apiOne()`, `getEventsStreamed()` and the
  attachment uploads (`createEventWithFile…`, `createEventWithFormData`) rejected with a plain
  `Error('Cannot find .meta in response.')`. They now reject with a `PryvError` whose `id` is `'wrong-core'`
  (`pryv.ERRORS.WRONG_CORE`) and `status` is `421`, the answer (with `coreUrl` when the core gave one) on
  `error.response.body`. Nothing is retried: build the connection with `Service.apiEndpointFor()` to reach the home
  core. Other answers are unchanged.
- **`pryv` typings: `events.get` parameters.** `EventQueryParams` declared `includeDeletion` (the API parameter is
  `includeDeletions`) and made every parameter required; all are now optional, as for the API. `tags`, which the v2
  API refuses, is no longer declared.
- **Published packages hold their sources only.** Each package's `files` list leaves its `test/` folder out of the
  npm tarball.
- **`@pryv/monitor`: no console output at load.** Loading the add-on printed `Pryv version …` with `console.log`.
- **`pryv` README: the `TEST_PRYVLIB_DNSLESS_URL` example missed its closing quote.**
- **`@pryv/monitor` README: listener names and arguments.** The deletion listener is `eventDelete` (not
  `eventDeleted`), and the `streams` listener receives the array of root streams (not a `{ streams }` object), as the
  code always did.

### Changed

- **`@pryv/socket.io` README: the `ws` override is no longer needed on a fresh install.** `engine.io-client` 6.6.9
  allows a `ws` release fixed for GHSA-37g9-w4hg-h9qr, so a new install of `@pryv/socket.io` resolves a fixed `ws`
  (`npm audit --omit=dev` clean). The README now says so and keeps the override only for applications whose lockfile
  still holds an older `engine.io-client`.

## 3.25.0 - 2026-12-11

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/encryption` 3.25.0 (`@pryv/delegation` 3.24.0 and `@pryv/cmc`
3.29.0 unchanged): `pryv` poll proof of access requests, on by default in the sign-in button and `AuthController`,
opt-in in `Service.startAccessRequest`. Needs open-pryv.io 2.0.0-rc.106 or later on the core to take effect; an older
core is used as before.

### Added

- **`pryv`: poll proof of access requests (RFC 7636 `S256`).** The key of an access request travels in the auth page
  and return URLs, and used to be enough to collect the access it grants. The app now sends `pollChallenge` (the
  SHA-256 of a random verifier it keeps) with the request; when the core echoes `pollChallengeMethod: 'S256'`, every
  poll of that request shows the verifier in the `Pryv-Poll-Verifier` header, and the core delivers the token (or the
  hand-off key) only to such a poll. The verifier is never in a URL, a state or the stored sign-in. A core without the
  feature drops the field and answers without the echo: no header is sent and nothing changes.
  - sign-in button and `AuthController` (popup and redirect): on by default, `authRequest.pollProof: 'none'` opts out
    (never sent); across a redirect the verifier is kept with the pending request in `sessionStorage`;
  - `Service.startAccessRequest(authRequest, { pollProof: true })`: opt in; the result then carries
    `pollChallengeMethod` and `pollVerifier` when the core stored the challenge;
  - `Service.pollAccessRequest(keyOrPollUrl, { pollVerifier })`, `Service.connectFromKey(key, { pollVerifier })` and
    `pryv.connectFromKey(key, serviceInfoUrl, customizations, { pollVerifier })`: the verifier given, else the one kept
    in this process for that request; an accepted request whose credentials were withheld throws a `PryvError`
    `poll-verifier-required`, never a credential-less `ACCEPTED`; the verifier of a request started in this process
    goes only to its server-issued poll URL (another URL carrying its key throws `poll-url-mismatch`);
  - error ids `invalid-poll-verifier`, `poll-verifier-required`, `poll-url-mismatch`, `poll-challenge-required` in
    `pryv.ERRORS`; typings
    (`AccessRequestPollOptions`, `features.accessRequestPollChallenge`, the new fields and options).

  Behaviour change with the browser default: a page that hands `state.key` to another process (its backend) to call
  `connectFromKey(key)` there gets `poll-verifier-required`; set `pollProof: 'none'` for that flow, or start the
  request with `startAccessRequest(..., { pollProof: true })` and pass `pollVerifier` along.

## 3.24.0 - 2026-12-11

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/encryption` 3.24.0 (`@pryv/delegation` 3.24.0 and `@pryv/cmc`
3.29.0 unchanged): `pryv` request timeout and cancellation, and two fixes of `getEventsStreamed()` (the DPoP proof of
a `SignedConnection`, a character split between chunks). Additive, no change without the new options.

### Added

- **`pryv`: timeout and cancellation of HTTP requests** (issue 88). Every request used to call `fetch()` without a
  signal, so a server that accepted the connection and never answered (or stalled the body) left the call pending
  until the runtime gave up (300 s on Node) with no way to cancel it. Now:
  - `connection.options.timeoutMs` (0, none, by default) and `connection.options.signal` (null by default) apply to
    every request of the connection, and of the `pryv.Service` it creates (`connection.service.options` is the same
    object);
  - `api`, `apiOne`, `get`, `post`, `accessInfo`, `getEventsStreamed`, `getLatestByContent`, `addPointsToHFEvent` and
    the `createEventWith…` methods take a last `{ signal, timeoutMs }` argument for that call: its `timeoutMs` replaces
    the connection's (0 turns it off), both signals apply;
  - `new pryv.Service(serviceInfoUrl, customizations, { timeoutMs, signal })` (then `service.options`) for service
    info, assets, sign-in, MFA, registration, access requests with their polling and the credential hand-off, and
    `pryv.SharedSecrets.retrieve(apiEndpoint, key, { timeoutMs, signal })`; a connection the service creates
    (`login`, `connectFromKey`, `new Connection(endpoint, service)`) starts with the service's `timeoutMs` and `signal`;
  - a call's `timeoutMs` of 0 turns the timeout off, null or absent keeps the connection's (or service's);
  - a timeout or a cancellation of a credential hand-off redemption rejects as it is, not as
    `credential-handoff-failed` (the one-time secret is not lost then);
  - the timeout covers the headers and the body (in `api()` each HTTP request, in `getEventsStreamed()` the whole
    stream) and rejects with the new `pryv.TimeoutError` (`name` `'TimeoutError'`, `timeoutMs`, the method and URL
    without query or token in the message); a cancellation rejects with the signal's reason;
  - `utils.fetchGet`, `fetchGetText` and `fetchPost` take the same options as a last argument; typings
    (`RequestOptions`, `TimeoutError`) updated.

  Nothing changes when no option is set.

### Fixed

- **`pryv`: `getEventsStreamed()` from a `SignedConnection` sent no DPoP proof.** The streamed read set the bearer
  token itself instead of the connection's auth headers, so a DPoP-bound token was presented without its proof (and
  under the wrong scheme) and the call was refused. It now uses the connection's auth headers like every other call.
- **`pryv`: `getEventsStreamed()` could corrupt a multi-byte character split between two network chunks** (a new
  decoder per chunk turned each half into a replacement character, e.g. in event contents or stream names). One
  streaming decoder now covers the whole response.

### Security

- Dev dependencies: root `overrides` pin `glob` to `^14.0.6` and `minimatch` (7.x to 11.0.9) to `^11.0.10`, closing the open dev-only advisories on `glob` and `minimatch` (test runner and lint tooling). No package change, nothing shipped is affected.
  The `glob` pin is written per parent (`mocha`, `test-exclude`, `globby`): npm 10 (Node 22) did not apply the
  version-range form to mocha's `glob` while it applied the `minimatch` one, and mocha then found no test file (CI red
  from that change on). CI installs with `npm ci` (the lockfile as is). `npm audit`: 0.

## @pryv/cmc 3.29.0 - 2026-12-08

`@pryv/cmc` 3.29.0, for open-pryv.io 2.0.0-rc.101 and 2.0.0-rc.102: `errorIds` mirrors the server's CMC reasons (the
seven reasons the catalogue did not list yet, among them the requester-side retry reasons of rc.101, then the rest of
the server catalogue, and the two invite-scope ids of rc.102), and `CmcErrorId` holds every value of `errorIds`.
Additive, plus a types-only fix. `pryv`,
`@pryv/socket.io`, `@pryv/monitor` and `@pryv/encryption` are unchanged at 3.23.0, `@pryv/delegation` at 3.24.0.

### Added

- **`@pryv/cmc` `errorIds`: seven server reasons the catalogue did not mirror yet.** `CAPABILITY_DESTINATION_REFUSED` and `HANDLER_DESTINATION_REFUSED` (open-pryv.io 2.0.0-rc.56), `COUNTERPARTY_CONFLICT_CHECK_FAILED` (2.0.0-rc.99), `HANDLER_ACCEPT_AWAITING_PAIRING` (2.0.0-rc.100), and the requester-side retry reasons `INCOMING_ACCEPT_UNFINISHED`, `INCOMING_ACCEPT_LINK_CLAIMED` and `INCOMING_ACCEPT_CAPABILITY_UNREADABLE` (open-pryv.io 2.0.0-rc.101, where an accept whose handling was cut is finished by the retry loop). Also in `CmcErrorId`. Additive.
- **`@pryv/cmc` `errorIds`: the rest of the server catalogue.** The 48 ids an open-pryv.io core records on a trigger (`content.failure.reason`) or answers as `error.data.id` that the export did not list yet, among them `CAPABILITY_ACCESS_NOT_FOUND` (`'cmc-capability-access-not-found'`; cores up to 2.0.0-rc.101 recorded `'capability-access-not-found'`), `INVALIDATE_LINK_FAILED`, the incoming-accept, back-channel, system-channel and revoke ids, and the write-hook ids (`EVENT_TYPE_NOT_ALLOWED`, `NOT_COUNTERPARTY`, `INVALID_EVENT_CONTENT`, `RESERVED_STREAM`, `MINT_FAILED`, `MINT_MISSING_USER`). Additive.
- **`@pryv/cmc` `errorIds`: where an invite may be written.** `CAPABILITY_REQUEST_APP_SCOPE_REQUIRED` (`'cmc-capability-request-app-scope-required'`) and `CAPABILITY_REQUEST_APP_ID_INVALID` (`'cmc-capability-request-app-id-invalid'`), both 400 at write from open-pryv.io 2.0.0-rc.102: an invite (`createInvite`) on a `scopeStreamId` outside `:_cmc:apps:*` is taken only from the account's personal token, its app scope then being `:_cmc:apps:<requesterMeta.appId>` (`appCode` by default), which must be an app code; any other token is refused there. Also in `CmcErrorId`. Additive.

### Fixed

- **`@pryv/cmc` typings: `CmcErrorId` holds every value of `errorIds`.** 38 values were missing from the union (among them `'cmc-peer-host-not-allowed'`, which 3.28.0 announced in it, `'cmc-verified-email-required'` and the scope-request ids). A test now keeps the declared `errorIds` equal to the runtime one and every value in `CmcErrorId`. Types only.

## @pryv/cmc 3.28.0, @pryv/delegation 3.24.0 - 2026-12-04

`@pryv/cmc` 3.28.0 and `@pryv/delegation` 3.24.0, for open-pryv.io 2.0.0-rc.100: `@pryv/cmc` names that hold a double
hyphen, versioned access ids in `revocationMatches` and `listSweeps`, the closed-platform and scope-update error ids and
`acceptScopeUpdate` `dataGrantAccessRef`; `@pryv/delegation` documents `keepAccessIds` as current ids. `pryv`,
`@pryv/socket.io`, `@pryv/monitor` and `@pryv/encryption` are unchanged at 3.23.0.

### Added

- **`@pryv/cmc` `errorIds.PEER_HOST_NOT_ALLOWED`** (`'cmc-peer-host-not-allowed'`, open-pryv.io 2.0.0-rc.100): a platform may limit its exchanges to listed platforms; an accept, refuse, chat or system trigger toward another one fails with this id. Also in `CmcErrorId`. Additive.
- **`@pryv/cmc` `errorIds.SCOPE_UPDATE_NARROWING_INCOMPLETE`** (`'cmc-scope-update-narrowing-incomplete'`) and **`acceptScopeUpdate` `dataGrantAccessRef`** (the grant's current `<id>:<serial>`), open-pryv.io 2.0.0-rc.100, where a scope update makes a new version of the grant and narrows what was made through it. Also in the typings. Additive.
- **`@pryv/delegation` `detachDelegate` `keepAccessIds`**: documented as the grants' current ids (`<id>:<serial>` once updated, bare only when never updated), which the open-pryv.io 2.0.0-rc.100 requires (`delegation-invalid-keep-list`, `data.currentSerial`, otherwise). No code change.
- **`@pryv/cmc` `errorIds.SCOPE_UPDATE_TARGET_STALE`** (`'stale-access-id'`, open-pryv.io 2.0.0-rc.100): a scope update naming the grant by the id of an earlier version of it. Also in `CmcErrorId`. Additive.

### Fixed

- **`@pryv/cmc`: `revocationMatches` and `listSweeps` with the id of an updated access.** The API lists an updated access as `<id>:<serial>` while revocation and sweep records name it by its id alone: `revocationMatches` never matched, and `listSweeps({ membershipAccessId })` (with the id `listMembers` gives) returned nothing. Both compare the access, whatever the serial.
- **`@pryv/cmc`: names that hold `--`.** `counterpartySlug` refused a user name or a host holding a double hyphen (`ab--cd`, a punycode host `xn--...`), so a relationship with such an account had `peerSlug: null` and no chat stream. A run of two or more hyphens of a name is now written with one more (`ab--cd` on `pryv.me`: `ab---cd--pryv-me`) and `parseCounterpartySlug` returns the names unescaped, as open-pryv.io does from 2.0.0-rc.100. Every other slug is unchanged. Never split a slug on `--` yourself.

## 3.23.0 - 2026-12-04

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation`, `@pryv/encryption` 3.23.0 and `@pryv/cmc` 3.27.0, for
open-pryv.io 2.0.0-rc.99: `@pryv/cmc` error ids for the counterparty identity check, authorship and slug conflicts,
and the `sentBy` union typing (a types-only breaking change); `@pryv/delegation` `createAccount` with `emailProof` and
`invitationToken`, and the invite and account-creation limit ids; `pryv` group settings typings and a `browser` field
for `fs` and `path`; `@pryv/socket.io` README: the `ws` override for Node.js applications. `@pryv/monitor` and
`@pryv/encryption` follow `pryv` with no change.

### Changed

- **`@pryv/cmc` typings: `ChatMessageContent.sentBy` is now `ChatSentBy`**, a union of `ChatSentByAccount` (`{ username, host }`, plus `disclosure?: 'pseudonym' | 'none'` and `pseudonym?` on a group's own copy) and `ChatSentByPseudonym` (`{ pseudonym }`). From open-pryv.io 2.0.0-rc.99 a group chooses what its members' replies disclose to the patient, so `sentBy` may be a pseudonym or absent. TypeScript code that read `sentBy.username` without a check now narrows first (`sentBy.username != null`). Types only, no runtime change; the README says never to assume `sentBy.username`.

### Added

- **`@pryv/cmc` `errorIds` for the counterparty identity check, internal-stream grants and authorship** (open-pryv.io 2.0.0-rc.99): `COUNTERPARTY_UNVERIFIED` (`'cmc-counterparty-unverified'`), `COUNTERPARTY_VERIFICATION_UNAVAILABLE` (`'cmc-counterparty-verification-unavailable'`), `CAPABILITY_OFFER_NOT_MINTED` (`'cmc-capability-offer-not-minted'`), `INCOMING_ACCEPT_GRANT_MISMATCH` (`'cmc-incoming-accept-grant-mismatch'`), `INCOMING_ACCEPT_GRANT_UNREADABLE` (`'cmc-incoming-accept-grant-unreadable'`), `BACK_CHANNEL_ENDPOINT_MISMATCH` (`'cmc-back-channel-endpoint-mismatch'`), `MINT_IDENTITY_UNAVAILABLE` (`'cmc-mint-identity-unavailable'`), `PROTECTED_STREAM_GRANT` (`'cmc-protected-stream-grant'`) and `COUNTERPARTY_NOT_AUTHOR` (`'cmc-counterparty-not-author'`). Also in the `CmcErrorId` typing; the README says where each appears. Additive.
- **`@pryv/cmc` `errorIds.COUNTERPARTY_IDENTITY_CONFLICT`** (`'cmc-counterparty-identity-conflict'`, open-pryv.io 2.0.0-rc.99): an accept refused because the account already relates to another identity whose per-peer stream ids would be the same. Also in `CmcErrorId`. Additive.
- **`pryv` typings: `account.getGroupSettings` / `account.setGroupSettings`** (`GroupSettings`, `MemberAttribution`: `'member' | 'pseudonym' | 'none'`), the setting of a group account that decides what a member's chat reply discloses to the patient. Personal token of the owner or of a delegate administrator; open-pryv.io 2.0.0-rc.99. Types only.
- **`@pryv/delegation` `createAccount`: `emailProof` and `invitationToken` parameters, `emailStatus` and `emailVerificationSent` in the result.** On a platform that requires a proved address at registration, open-pryv.io 2.0.0-rc.99 no longer stores an unproved `email` as the created account's email: with `emailProof` (the proof of `POST {register}email-challenge/verify` for that address) the address is the account's email, proved, and a proof that is not valid is refused with `forbidden` (403, `data.emailVerificationRequired: true`); without it the address is recorded pending and a verification link is mailed to it. The result now carries `emailStatus` (`'proved'`, `'asserted'`, `'pending'`) and, with `'pending'`, `emailVerificationSent`; both are absent when no `email` was given or from an earlier core. `invitationToken` (needed where the platform's registration requires an invitation token) was accepted by the core but not forwarded by the library: it now is. Typings `CreateAccountParams`, `CreateAccountResult`, `CreatedAccountEmailStatus`; README and JSDoc.
- **`@pryv/delegation`: `errorIds.CHAIN_NOT_ALLOWED` (`delegation-chain-not-allowed`), documented on `getToken`, `acceptAttach` and `createAccount`.** From open-pryv.io 2.0.0-rc.98 a delegate token (a connection obtained with `getToken` / `openControlled`) is refused with `403 delegation-chain-not-allowed` on these three calls: a delegate token does not act as a delegate of the accounts the controlled account manages, so they need a sign-in of the account itself. `requestAttach` (inviting a co-delegate) stays allowed. The error already surfaced as a `DelegationError` with that `id`; the constant, the typings, the JSDoc and the README table name it. No behaviour change in the library.
- **`@pryv/delegation`: `createAccount({ invitationToken })`, `errorIds.TOO_MANY_PENDING_INVITES` (`delegation-too-many-pending-invites`) and `errorIds.TOO_MANY_ACCOUNTS_CREATED` (`delegation-too-many-accounts-created`), for open-pryv.io 2.0.0-rc.99.** From that core release `createAccount` follows the platform's registration policy: where registration needs an invitation token, pass it as `invitationToken` (the wrapper now forwards it; it was dropped before), else the call rejects with `400 invitationToken-invalid`; while the platform setup is pending, `403 forbidden`; past the daily limit, `429 delegation-too-many-accounts-created` (`data: { limit, retryAfterSeconds }`); an email held by another account, `409 item-already-exists` (`data: { email }`); a wrong token and an email held by another account count toward the daily limit, other failures do not. Those three non-`delegation-*` ids reject as plain API errors, not as a `DelegationError`. `requestAttach` past the pending-invite limit rejects with `429 delegation-too-many-pending-invites` (`data.side` `'received'` or `'sent'`). Invites expire after 30 days (left out of the lists, `acceptAttach` answers `410 delegation-invite-expired` and deletes the invite), and `refuseAttach` applies to pending invites only (`404 delegation-not-found` otherwise). Also named: `errorIds.INVALID_USERNAME` (`delegation-invalid-username`) and `errorIds.INVALID_KEEP_LIST` (`delegation-invalid-keep-list`), which the core already answered. JSDoc, typings (`CreateAccountParams.invitationToken`), README section "Limits and invitation tokens" and the example updated.

### Fixed

- **`pryv`: browser bundlers no longer warn about `fs` and `path`.** The package's `browser` field maps both Node built-ins (used only by the Node-only `createEventWithFile()`) to empty modules, so Vite, webpack and others stop printing "externalized for browser compatibility" or needing a `fallback`. In a browser `createEventWithFile()` still throws its "only available in Node.js" error; use `createEventWithFormData()` there.

### Security

- **Development and test dependencies refreshed (`npm audit` 16 to 5 moderate, all development-only; 0 for what ships).** The repository overrides `ws` to `^8.23.0` (GHSA-37g9-w4hg-h9qr, reached through `socket.io-client` -> `engine.io-client`) and takes the non-breaking `npm audit fix` updates (typescript-eslint, mocha, terser, eslint-plugin-import-x). An override does not reach applications that install `@pryv/socket.io`: the add-on's README now tells Node.js applications to add the same `ws` override until `engine.io-client` allows a fixed `ws`.

## 3.22.0 - 2026-12-04

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation`, `@pryv/encryption` 3.22.0 (`@pryv/cmc` unchanged at
3.26.0): the sign-in button label format can be set by the service, and an apiEndpoint is read the way `new URL()`
reads it (security).

### Added

- **`pryv` sign-in button label format: button message `LOGIN_LABEL`.** The signed-out button's text is now
  `LOGIN_LABEL` with `{LOGIN}` (the `LOGIN` message) and `{serviceName}` filled in, so a service can phrase it per
  language (e.g. "Sign in with Health Data Safe") in its `buttonSignInMessages.json`. Default `{LOGIN}: {serviceName}`:
  the label is unchanged for services that do not define it.

### Security

- **`pryv`: an `apiEndpoint` is read the way `new URL()` reads it, and an ambiguous one is refused.**
  `utils.extractTokenAndAPIEndpoint` (used by `new pryv.Connection(apiEndpoint)`) took everything up to the last `@`
  as the token, so an `@` in the path, query or fragment (`https://good.example/@other.example/`) made the library call
  another host than the one `new URL(apiEndpoint).host` names: an application that checks the host of an endpoint it
  received before opening a connection could be sent elsewhere, with the token text. The token is now the user part of
  the authority only; an endpoint with an `@` after the authority, more than one `@`, a backslash, white space or a
  control character throws `Invalid apiEndpoint: ambiguous URL`. The endpoint is now read against a strict grammar:
  `http` or `https` only, a token of URL user-part characters without `:` or `%` (a `user:password@` part is refused),
  an ASCII host name (a Unicode name is given in its `xn--` form), IPv4 or bracketed IPv6 address with an optional
  port, a path without query or fragment; and
  `new URL()` must parse it to the same host. A value that is not a string (a `URL` object), or a string with
  surrounding white space or a trailing newline, now throws instead of being accepted. `utils.buildAPIEndpoint` refuses
  a token outside that grammar and checks that what it builds reads back the same; `Service.buildAPIEndpoint` (and so
  `apiEndpointFor`, `login`, the MFA calls) refuses a username other than letters, digits and `-`, which could move the
  endpoint, and the password sent to it, to another host. `utils.decomposeAPIEndpoint` names no username when the part
  matching the template is not one (`https://tok@other.example/x.pryv.me/` is not on pryv.me). `@pryv/socket.io`
  percent-encodes the token in its query. Pryv endpoints never hold the refused forms, so valid endpoints parse as
  before (`connection.endpoint` keeps the host as written). Applications that validate an endpoint should compare
  `new URL(connection.endpoint).host`, the endpoint the library calls.

## 3.26.0 - 2026-12-01

`@pryv/cmc` 3.26.0 only (`pryv` and the other packages stay 3.21.0): revoke helpers wait for the outcome and throw on
failure (behaviour change), `listRelationships` for the relationship records, member replies with `sentBy`, app-token
leave documented.

### Changed

- **Behaviour change: `@pryv/cmc` `leaveMembership`, `revokeRelationship`, `revokeAcceptance` and `revokeMembership` wait for the revoke's outcome (up to 60 s by default) and throw when it fails, where they resolved at once before.** The core answers a `consent/revoke-cmc` write `pending` and revokes afterwards, so these helpers resolved while the revoke could still fail (for example a leave written with an app token, which may not delete the back-channel the member's core minted; cores from the release that lets a scope-holding app leave accept it): the app told the person they had left while the membership stayed. They now resolve `{ revokeEventId, status: 'completed' }` (they resolved nothing before) once the trigger completes, and throw `CmcError` when it ends `failed` (`err.id` the failure reason, `err.cause` the failure with `revokeEventId`) or when the core refuses the write (`cmc-revoke-forbidden`, `err.cause` the API error; cores that check revokes at write). New options, like `acceptInvite`: `waitForCompletion` (default `true`; `false` resolves right after the write with `status: 'pending'`, the previous behaviour plus the result), `completionTimeoutMs` (default 60000, the core tells the counterparty before it deletes; past it `CmcError` `cmc-capability-timeout` with `err.cause.revokeEventId`, the revoke may still complete) and `completionPollIntervalMs` (default 300). A revoke that deletes the connection's own access (the trigger's author is the access it names) resolves `completed` once its token is refused; a token refused while waiting on any other revoke throws `CmcError` `cmc-revoke-outcome-unknown` (new client-side id, `err.cause.revokeEventId`), since the outcome is then not known. `revokeMembership` (administrator side) now waits the same way and resolves `{ revokeEventId, status }`. Typings: `RevokeResult`, `RevokeCompletionOptions`, `errorIds.REVOKE_OUTCOME_UNKNOWN`. Callers that ignored the result keep working, but now wait for the outcome and see failures. Against a core that does not check revokes at write, an app-token leave can throw `cmc-revoke-forbidden` from the failed trigger while that older core still carries the revoke out on a later retry: re-read the relationship before telling the person it is still in place.

### Added

- **`@pryv/cmc` `listRelationships(conn, { scopeStreamId, state, limit, fromTime, toTime })`**: reads the `consent/relationship-cmc` records the requester's core keeps, one per accepted relationship on the invite's stream (single-use and open-link alike), and resolves `{ relationships, truncated }`. Each record gives `counterparty` (`{ username, host }`), `peerSlug`, `scopeStreamId`, `appCode`, `inviteEventId`, `mode`, `membership`, `features`, `state` (`live` / `ended`), `acceptedAt`, `endedAt`, `endedBy` and `time` (first accept): identity and state only, no endpoint or token. `state` defaults to `'live'` (`'ended'`, `'all'`). Works with a membership connection, so a group member gets the roster of an open link on its teams' streams. Relationships accepted before the core wrote these records have none. Only events with a server-made id (`cmcrl_` prefix) are listed, so a look-alike written by a client on an older core is ignored. Constant `ET_RELATIONSHIP`; typings `RelationshipRosterEntry`, `RelationshipState`.
- **`@pryv/cmc` member replies on a patient's chat.** On cores that relay them, a group member's `sendChat` through the membership connection reaches the patient as the group, with `content.sentBy` (the member) set by the server on both sides: the README says who may reply and how to show it (`from` stays the author; `sentBy` beside a `from` is the sending core's statement, shown under it, never in its place). New error id `errorIds.MEMBER_CHAT_RATE_LIMITED` (`'cmc-member-chat-rate-limited'`, HTTP 429 with `Retry-After`). Typing `ChatMessageContent` (`content`, `from?`, `sentBy?`).
- **`@pryv/cmc` README: leaving with an app token.** On cores that allow it, an app token holding `contribute` or `manage` on a relationship's scope stream may revoke that relationship, so `leaveMembership` works from a member's app without the personal token.

## 3.21.0 - 2026-12-01

`pryv` 3.21.0 (a minor: `authRequest.requesterDisplay`, typing fixes) and `@pryv/cmc` 3.25.0 (a minor: two new `errorIds`); `@pryv/delegation` 3.21.0 (typings: `origin`); `@pryv/socket.io`, `@pryv/monitor` and `@pryv/encryption` follow `pryv` to 3.21.0 with no change.

### Added

- **`pryv`: `authRequest.requesterDisplay`** (`{ name, logoUri?, purpose? }`, typed `AuthRequesterDisplay`; `name` and `purpose` are a text or texts by language code). How the auth page may name your app when the platform's app catalog does not know its `requestingAppId`: the page shows it as self-declared, with the app id and a "not verified" note, never in place of a catalog entry; the logo is shown only when its host is on the platform's `access:logoHosts` list. Sent as given by `Service.startAccessRequest` and the sign-in button. `startAccessRequest` returns the core's echo as `requesterDisplay` (its stored form: texts trimmed and normalised, `logoUri` in its canonical URL form, or without `logoUri` when the logo host is not allowed); the `NEED_SIGNIN` state carries it too. Absent echo: an older core, or a platform that does not show declared names; the request still succeeds and the page shows the app id as before. A malformed value is refused by a core that supports it (`400 invalid-parameters`). Needs open-pryv.io 2.0.0-rc.94 or later.
- **`@pryv/cmc` `errorIds`: `ACCEPT_WITHDRAWN`** (`'cmc-accept-withdrawn'`, on the accepter's accept trigger: a queued retry of an accept whose consent ended meanwhile, or that a newer accept for the same counterparty and scope replaced; nothing is minted or delivered again) **and `INCOMING_ACCEPT_SUPERSEDED`** (`'cmc-incoming-accept-superseded'`, on the requester's core: an accept received before the one the relationship is paired with, refused when retried). Both are permanent, never retried, and returned by open-pryv.io 2.0.0-rc.90 and later. Also in the `CmcErrorId` typing.
- **`@pryv/delegation` typings: `DelegateRecord.origin` and `ControlledRecord.origin`** (`DelegationOrigin`, `'created' | 'attached'`): how the relationship was made, set by the core (open-pryv.io issue 174). Optional: absent from cores up to 2.0.0-rc.92. Types only, no runtime change.
- **`pryv` typings: `AccountInformation.emails`** (`AccountEmail[]`, the result of `account.get` / `account.update` on cores with multiple emails per account): `value`, `primary`, `status` (`'pending' | 'verified'`), `verifiedAt`, `verificationMethod` (`AccountEmailVerificationMethod`) and `verificationCooldownUntil` (the time until which a new verification mail for the address is refused, `null` when no cooldown runs; optional, absent from cores up to 2.0.0-rc.92; a refused resend's `retryAfterSeconds` stays authoritative). Types only, no runtime change.

### Fixed

- **`pryv` typings: `streams.delete` and `events.delete`** (issue 83). `streams.delete` takes `mergeEventsWithParent?: boolean` (was the misspelled `mergeEventsWithParents`, a required `'true' | 'false'` string) and answers `{ stream }` (the first call trashes the stream) or `{ streamDeletion, updatedEvents? }` (a call on a trashed stream deletes it for good; `updatedEvents` items are `StreamDeletionUpdatedEvent`). `events.delete` answers `{ event }` (trashed) or `{ eventDeletion }` (deleted for good). `ItemDeletion` gains the optional `integrity` that event deletions carry. `apiOne(method, params, expectedKey)` accepts a key of any answer shape and types the value it returns. TypeScript code reading `event` or `stream` from the full answer of these two calls now narrows first (`'event' in res`). Types only, no runtime change.
- **`pryv` typings: `accesses.get` `accessDeletions`** are typed `AccessWithoutCredentials` (no `token`, no `apiEndpoint`), as the server lists them; the `hfs.*` and `followedSlices.*` method typings are marked `@deprecated` (Open Pryv.io v1 servers only). Types only.

## 3.24.0 - 2026-11-25

`@pryv/cmc` 3.24.0 (a minor: an invite can require a verified email address); `pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption` stay at 3.20.0.

### Added

- **`@pryv/cmc`: an invite can require a verified email address.** `createInvite({ requireVerifiedEmail: true })` (the permissions must ask `:system:email` at `read`), `readOffer().requireVerifiedEmail`, `errorIds.VERIFIED_EMAIL_REQUIRED`. Enforced by a platform whose service info has `features.cmcRequireVerifiedEmail`; an older one ignores it (pryv/open-pryv.io#173).

## 3.20.0 - 2026-11-25

`pryv` 3.20.0 (a minor: security fixes of the sign-in button, see Security, with the two behaviour changes marked BREAKING under Changed) and `@pryv/cmc` 3.23.1 (a patch: the `authUrl` check, see Security); `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption` follow `pryv` to 3.20.0 with no change.

### Security

- **`pryv` sign-in button: content coming from the service is no longer written as HTML.** The button text (service name, username, messages) is written as text. The button HTML of the service's assets is filtered: structural elements, classes, styles and images are kept; scripts, event handlers, links and embedded content are removed, and the built-in button is used when the HTML has no `#pryv-access-btn-text` element. The sign-in and account pages are opened only when their URL is http(s). Before this release, a service information document could run script in the page embedding the button. This matters most for apps that let the page address choose the platform (`pryv.Browser.serviceInfoFromUrl()`): update, and pass the new `allowedServiceInfoUrls` option when your app serves known platforms. Custom button HTML: see Changed for what is filtered.
- **`pryv` sign-in button: a stored sign-in is used only with the platform it was made on.** The sign-in is stored with the service information URL of its platform and ignored under another one. Before this release, an app that takes its platform from the page address (`pryv.Browser.serviceInfoFromUrl()`) showed a person as signed in under the service information named by a link, and a sign-in made under such a link stayed remembered for the app's usual platform. No access token was sent to the other platform. The return of a sign-in by redirection is accepted only under the platform that started it.
- **`@pryv/cmc`: `requestAcceptUrl` / `requestAccept` and `requestScopeUpdateUrl` / `requestScopeUpdate` refuse an `authUrl` that is not http(s).**

### Added

- **`AuthController.platform`** (read-only) and `StoredAuthorizationData.platform`: the platform of a sign-in.
- **`pryv.Browser.serviceInfoFromUrl(url, { allowedServiceInfoUrls })`**: accept only the listed services from the page address (exact match, once normalised).
- **`pryv` typings for signed webhook calls.** `WebHook` gains the read-only `signed?: boolean`; `webhooks.create` answers a `WebHookWithSecret` (the webhook with its signing `secret?: string`, `whsec_...`, returned once); the new `webhooks.rotateSecret` (`{ id }`, answers a `WebHookWithSecret` with the new secret) is typed in `APICallMethods`. Types only, no runtime change. Both fields are absent from cores that do not sign webhook calls. Needs an open-pryv.io release after 2.0.0-rc.87.
- **`pryv` typings for webhook scopes:** `WebHook.scopes?` (`WebHookScopes`, a map of named `WebHookScope` `{ kind?: 'events' | 'streams' | 'accesses', query? }`, kind `WebHookScopeKind`), accepted by `webhooks.create` and `webhooks.update`.

### Fixed

- **`pryv` sign-in button: the messages of the service** (`LOADING`, `ERROR`, `LOGIN`, ... of `buttonSignIn.messages`) are shown on the button; they only reached the account menu. `LOGOUT_CONFIRM`, the key existing services define, is read as `SIGNOUT_CONFIRM`. Default messages fill the missing keys, as before. The button of a service that defines messages can show other words than before (pryv.me: "Login" instead of "Signin").

### Changed

- **BREAKING (sign-in button, custom HTML): what is filtered.** Kept elements: `div span p br b i strong em small img a button`; any other (inline `svg`, `iframe`, `form`, `input`, `style`, `script`, ...) is removed with its content. Kept attributes: `class title alt role dir lang style width height aria-*`, an `id` starting with `pryv-access-btn`, an absolute http(s) `src` of an image; any other (`on*`, `href`, `data-*`, ...) is removed. A warning in the console says what was. Markup or HTML entities in a service name, a username or a message are shown literally. An auth page URL that is not http(s), in the answer of an auth request or of a poll, ends in `ERROR` (`error.id: 'invalid-auth-url'`); an account URL that is not http(s) hides "Manage my account" (a relative one, of the page's own origin, is accepted).
- **A sign-in stored by an earlier version is kept**, but not used on a page whose address names a platform (`pryvServiceInfoUrl`): sign in again there, once. Another spelling of the same service information URL has its own stored sign-in. **A custom button that stores the sign-in itself must store `platform: auth.platform`** (see README): otherwise its sign-ins are never restored on pages whose address names a platform.
- **BREAKING: `pryv.Browser.serviceInfoFromUrl()` answers `undefined` for a value that is not an absolute http(s) URL.** Typing: `(url?, options?) => string | undefined`.
- **`pryv` typings: `webhooks.create` params now match the API**, `{ url: string; scopes?: WebHookScopes }`. They were typed `{ webhook: { url?, state? } }`, a shape the server refuses (it takes `url` and `scopes` at the top level and refuses `state`). Type-only breaking change: TypeScript code that passed `webhook: { ... }` or `state` must pass `url` (and `scopes`) directly; the call it made was already refused at runtime. `webhooks.update` also accepts `scopes` in `update`, next to `state`.

## 3.19.0 - 2026-11-06

`pryv` 3.19.0 (a minor: new public API and state fields, see Added, and a typing change, see Changed); `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption` follow `pryv` to 3.19.0 with no change; `@pryv/cmc` unchanged (3.23.0).

### Fixed

- **`pryv` sign-in from stored credentials checks that the stored access covers the requested permissions** (issue #81). On page load the controller restored the stored sign-in without comparing its access with `authRequest.requestedPermissions`: after an app widened its request (a new stream, a higher level), a returning person kept the old access, the app never asked for the new permissions, and every call on the new stream answered `forbidden`. When a sign-in is stored and stream permissions are requested, the controller now reads the stored access with one `access-info` call. Covered (same `streamId` or `'*'`, level at least the requested one: `read` < `contribute` < `manage`, `create-only` covered by `create-only`, `contribute`, `manage`; a requested `none` needs nothing; feature permissions ignored; a personal access covers everything; no parent-stream coverage; the local store prefix is ignored, `:local:x` being the same stream as `x`): signed in as before. Not covered: not signed in, the state is `INITIALIZED` with `reasonId: 'MISSING_PERMISSIONS'` and `missingPermissions`, and a click on the button asks for the access again (the auth page updates the app access in place); the stored sign-in is kept until the next sign-in replaces it. A refused token (`invalid-access-token`, `forbidden`): not signed in, `reasonId: 'STORED_ACCESS_REFUSED'`, the account marked unavailable. A network error or any other failure: signed in as before, so an offline start keeps the sign-in.
- Two cases still sign in, with `missingPermissions` on the `AUTHORIZED` state: an access through account delegation (`accessInfo().delegation.isDelegatedAccess`), by choice not asked for again automatically (the app may offer it and read `missingPermissions`); and a stored sign-in already made for this same request, where asking again would not help. Every sign-in through the auth request (popup or redirect) now stores a fingerprint of its requested permissions with the account (`permissionsFingerprint`, from the sorted `streamId` + `level` pairs; feature permissions ignored); when it matches the current request and the access still does not cover it (an older core, an update the core refused), the person is signed in rather than asked on every page load. Sign-ins stored by earlier versions have no fingerprint and are asked again once.
- The return of a sign-in by redirection (`returnURL`) is not checked: the stored sign-in is used as before while the return replaces it, so the page does not briefly show the signed-out state (and no `access-info` call is made with a token the auth page may just have replaced). The default button reports such a return with the new `loginButton.hasAuthReturn()`; a custom button may implement it.

### Added

- **`pryv.Auth.missingPermissions(requestedPermissions, accessInfo)`** and **`authController.missingPermissions(accessInfo)`**: the requested stream permissions an access does not cover (empty when covered), by the rule above. An account switch without sign-in (`switchTo`) carries `missingPermissions` on its `AUTHORIZED` state too. Typed: `MissingPermissions`, `MissingPermissionsAccess`, `INITIALIZED.reasonId` / `missingPermissions`, `ACCEPTED.missingPermissions`, `StoredAuthProfile.permissionsFingerprint`, `CustomLoginButton.hasAuthReturn`.

### Changed

- **`pryv` typings: `PermissionLevel` includes `'none'`**, as the API does. A TypeScript `switch` over `Permission.level` that is checked for exhaustiveness must handle it.

## 3.18.0 - 2026-11-03

`pryv` 3.18.0 (a minor: `Connection#accessInfo()` now rejects an error answer, a behaviour change, see Changed) and `@pryv/cmc` 3.23.0 (a minor: `listMembers` returns `displayName`); `@pryv/socket.io` and `@pryv/monitor` carry the fixes below; `@pryv/delegation` and `@pryv/encryption` follow `pryv` to 3.18.0 with no change.

### Added

- **`pryv` typings for account auto-deletion.** `account.getAutoDeletion` and `account.setAutoDeletion` are typed in `APICallMethods` (types `AutoDeletion`, `AutoDeletionSetParams`, `AutoDeletionSetting`, `AutoDeletionMode`, `AutoDeletionAction`), and `ServiceInfo.features.autoDeletion` as `AutoDeletionFeature`. Types only, no runtime change. The methods exist on cores whose service info advertises `features.autoDeletion`.
- **`@pryv/cmc` `listMembers` returns the member's `displayName` when the core keeps it** (open-pryv.io release after 2.0.0-rc.71). Such cores store the name a member gave in its membership request (`requesterMeta.displayName`) on the membership access, and `listMembers` returns it as `member.displayName`. The key is left out when there is none: memberships accepted by earlier cores, or requests made without a display name. `MemberRecord.member` is typed `{ username: string | null; host: string | null; displayName?: string }`.
- **`pryv` typings for account transfer.** `account.setAutoDeletion` takes `transfer` (`AutoDeletionTransferParams`: beneficiary `email`, optional `name` and `dateOfBirth`, `notifyBeneficiary`, `fallback`) with `action: 'transfer'`; the setting answers it as `AutoDeletionTransferSetting` (never the name or date of birth, `identityGiven` instead), and `AutoDeletion` gains `transfer` (`AutoDeletionTransferState`) and `claimWindowDays`. The public `account.transferClaim` and `account.transferDecline` are typed in `APICallMethods`. Types only, no runtime change.

### Changed

- **`pryv` `Connection#accessInfo()` rejects an error answer and caches successes only** (issue #80; behaviour change). For an unknown, expired or deleted token it used to resolve with the server's answer `{ error: { id: 'invalid-access-token', ... } }` and cache it, so every later call returned that cached error. It now rejects with a `PryvError` built as `apiOne()` builds it: the message names the method (`getAccessInfo`) and the server's error id and message, and `innerObject` is the server's error (`e.innerObject.id === 'invalid-access-token'`). A failure is never cached: the next call asks the server again; a failed `accessInfo(true)` refresh still leaves a previously cached success in place. Code that checked `.error` on the resolved value must catch instead. `Connection#username()` rejects with the same error (its message changes from `Failed fetching accessinfo: ...` to the `apiOne()` form). The account switch of the auth controller is unchanged (a refused access still marks the account unavailable).

### Fixed

- **`pryv` `Connection#revoke()` on a token that is already invalid resolves `null`**, as documented, instead of trying `accesses.delete` with no id. With `throwOnFail` false, a failed `accesses.delete` now resolves `null` too instead of rejecting (the call was not awaited).
- **`@pryv/monitor` `start()` resolves only once its update methods are ready** (issue #79). With the `Socket` update method, `await monitor.start()` resolved after the initial `events.get`, before the socket was open and its scoped `subscribe` acknowledged, so an event created right after `start()` sent no notification and was only shown on a later change. `start()` now waits for every update method's `ready()` (for `Socket`: open, subscribed), and `Socket` then runs one `updateEvents()`, so a change written between the initial fetch and the subscription is emitted too, before `start()` resolves. `EventsTimer` and custom update methods are waited for the same way; `ready()` still runs once per READY (a call while the socket is opening waits for that opening), and an update method added after `start()` gets it at once, as before. A failing `ready()` (for example `Socket` without `@pryv/socket.io` loaded) is now emitted as `error` (once, also when several calls wait for the same opening) instead of an unhandled rejection: on start, with no `error` listener, `start()` rejects with it (see below); on later calls (after an update, or for an update method added to a started monitor) it is only emitted as `error`, and dropped if nothing listens. A monitor stopped while its socket is opening or subscribing closes that socket, `start()` settles, and the monitor can be started again. The custom update method contract is described in the `@pryv/monitor` README.
- **`@pryv/monitor` `start()` that rejects leaves the monitor stopped.** When an update method's `ready()` fails and nothing listens to `error`, `start()` rejects with that error; the monitor is now stopped (`started` false, `stop` emitted so the update methods clean up) instead of staying started without its update methods, and can be started again.
- **`@pryv/monitor` `Socket` update method no longer duplicates its listeners.** Rebuilding the socket after the transport gave up (`reconnect_failed`), or starting a stopped monitor again, added the update method's `notificationsChanged`, `accessUpdated` and `error` listeners once more on the same `connection.socket`, so each notification ran `updateEvents()` several times and `accessUpdated` was emitted several times. The previous listeners are now removed first, and `stop()` removes them.
- **`@pryv/socket.io` scoped subscriptions survive a reconnection.** After socket.io reconnected on its own, the server-side connection was a new one, without the subscriptions made with `connection.socket.subscribe(...)`, so `notificationsChanged` stopped for good (that connection only gets the coarse `eventsChanged` / `streamsChanged` / `accessesChanged`). The add-on now keeps the subscriptions it made (minus the refused and the unsubscribed ones), sends them again after each reconnection, then emits a new `reconnect` event (`{ resubscribed }`) so consumers can fetch what changed while disconnected. A `subscribe()` whose ack was lost with a disconnection resolves with the ack of that re-subscription, and one still waiting when the socket is closed resolves `{ ok: false }`. Also fixed: each reconnection registered the relays of the server events again, so after `n` reconnections every notification was emitted `n + 1` times.
- **`@pryv/monitor` `Socket` update method keeps up after a reconnection.** On `reconnect` it fetches what changed while disconnected (`updateEvents()` and `updateStreams()`), and follows the coarse signals if the subscription was not accepted again. Before, it went silent after socket.io's first automatic reconnection.
- **`@pryv/monitor` `Socket` update method no longer waits forever for the subscribe ack.** An ack lost with a disconnection that is not followed by a reconnection (so no re-subscription) left the opening, and `start()`, pending. The wait is now bounded (`new Monitor.UpdateMethod.Socket({ subscribeTimeoutMs })`, default 15000): the opening then fails through the usual path (`error` emitted, or with no `error` listener `start()` rejects and the monitor is stopped) and the socket is closed, so a next update opens it again.
- **`@pryv/socket.io` handles socket.io giving up reconnecting.** The add-on listened for `reconnect_failed` on the socket, but socket.io-client 4 emits it on its Manager, so after the retries nothing happened: `connection.socket` kept its dead handle and never reported it. It now closes the socket, drops its subscriptions and emits `error` (the `Socket` update method of `@pryv/monitor` then reopens on its next update). With no `error` listener on `connection.socket` it logs a warning instead of emitting, as an `error` event without listener would be an uncaught exception.
- **`@pryv/monitor` `Socket` update method: a transport failure never throws.** A socket error (for example socket.io giving up reconnecting, now reported, see above) is emitted as `error` on the monitor only when it has `error` listeners; otherwise it is logged as a warning, since it arrives inside socket.io-client where an `error` event without listener would be an uncaught exception. Either way the dead socket is dropped and reopened on the monitor's next update. `start()` still rejects as described above.
- **`@pryv/socket.io` `close()` lets the socket be opened again.** `close()` kept its closed socket.io-client socket, which never connects again (a later emit is only buffered), so a next `open()` returned that dead handle at once. A `@pryv/monitor` stopped and started again (or whose socket was closed after a subscribe timeout, or while opening) then got no notifications at all. `close()` now drops the handle, and `open()` creates a new socket.
- **`@pryv/socket.io` closes a socket whose first connection failed.** `open()` dropped its reference before closing it (the close then failed silently), so socket.io-client kept retrying that socket in the background after `open()` had rejected.
- **`@pryv/monitor` `monitor.stop()` clears the `EventsTimer` pending timeout.** `EventsTimer` had no `stop()`, so its timeout stayed scheduled after the monitor stopped (it did nothing when it fired, but kept a Node process alive for up to one more interval).

## 3.17.3 - 2026-10-27

`@pryv/cmc` 3.22.0 (a minor: `readOffer` gains a field and `listAcceptedRelationships`'s `limit` changes meaning) and `pryv` 3.17.3 (a patch: one fix, below); `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption` follow `pryv` to 3.17.3 with no change.

### Fixed

- **`pryv` attachment uploads refine `deltaTime`.** `Connection#createEventWithFormData` and `Connection#createEventWithFileFromBuffer` did not read the response's `meta`, so uploads through them never refined the server-time offset (`deltaTime`); only `createEventWithFile` did. All three now go through one helper that applies the response `meta` like every other API call, in Node and in browsers. An API error answer (which carries `meta`) is still returned as the body; only an answer that is not a Pryv API answer (for example a proxy's JSON error) now throws, as `createEventWithFile`, `post` and `get` already do.

- **`@pryv/cmc` re-opening a used link no longer leaves a failed trigger** (issue #75). `readOffer` now also returns `capabilityState` (`'open'`, `'consumed'`, `'invalidated'`, or `null` when it could not be read), taken from the capability access's `clientData.cmc.capability.state` that `access-info` already returns. `acceptInvite`, `acceptMembership`, `refuseInvite` and `declineMembership` throw `CmcError` with `cmc-capability-consumed` (a single-use link already accepted) or `cmc-capability-invalidated` (withdrawn by the requester) before writing anything, instead of writing a `consent/accept-cmc` or `consent/refuse-cmc` trigger the server then marks `failed`. `acceptMembership` reports that state before checking `grantedScopes`. Callers already handling those ids see no difference except that no event is left behind. When the state cannot be read the trigger is written as before and the server decides; a race between two accepters can still leave a failed trigger. `refuseInvite` and `declineMembership` now read the offer first (one more round trip to the capability). `readOffer` also resolves `requester.username` from `service.info` when `access-info` fails (it was null then).
- **`@pryv/cmc` `listAcceptedRelationships` leaves out failed accept triggers** (they never made a relationship), whatever `includeWithdrawn` says.

### Changed

- **`@pryv/cmc` `listAcceptedRelationships` `limit` caps the relationships returned, not the events read.** Before, one `events.get` of `limit` events was made and at most `limit` records came back, fewer when some were left out. Now events left out (failed triggers, and ended relationships unless `includeWithdrawn`) do not count against `limit`: the client reads further pages (`skip`, pages of `max(limit, 100)` events) until `limit` records are kept or the events run out, so it may make several `events.get` calls. Same signature and record shape; a pile of failed triggers can no longer push real relationships out of the result.

## 3.21.1 - 2026-10-20

`@pryv/cmc` 3.21.1 only (documentation and types; no behaviour change in the client; the other packages are unchanged at 3.17.2).

### Changed

- `invalidateCapability` documentation and the `InviteStatus` type comment: with open-pryv.io 2.0.0-rc.56 and later it also withdraws a single-use invite nobody accepted yet (its status becomes `invalidated`, a later accept fails with `cmc-capability-invalidated`); it stays a no-op on an accepted single-use invite and on any single-use invite with an earlier core. The offer text stays readable through the link until it expires, so give invites you may withdraw a short `expiresAt`.

## 3.21.0 - 2026-10-15

`@pryv/cmc` 3.21.0 only (the other packages are unchanged at 3.17.2). Needs open-pryv.io 2.0.0-rc.53 or later for group memberships.

### Added

- **`@pryv/cmc` group membership.** A group (a practice, a research team) is an ordinary Pryv
  account whose members are other accounts; members invite patients on the group's behalf and read
  a patient's data under an access that names them, created by the group's core. No backend is
  needed. Needs cores that support group membership.
  - Member side: `requestMembership(conn, { group, scopeStreamIds, appCode, displayName })` writes
    a membership request (`request.membership: true`, `contribute` on team streams of the group's
    account, `features` `{ chat: false, systemMessaging: true }` by default: a membership never
    has chat) and returns its `capabilityUrl` to show as a QR code or link to an administrator;
    `waitForMembership(conn, { group })` returns the membership endpoint once that group accepted
    (an acceptance from anyone else is ignored, and an arrival carrying the server's `membership`
    marker must have it true); `requestMemberAccess(membershipConn, { counterparty,
    scopeStreamId, permissions?, expireAfter? })` returns an access on a patient's account from the
    synchronous answer (`{ apiEndpoint, accessId, name, expires, attribution }`, the token is
    returned once and never stored); `isMemberAccessRetryable(err)`; `leaveMembership(conn,
    { inviteEventId })` (before the request is accepted it throws `cmc-capability-invalid`: the
    request simply expires).
  - Administrator side (personal or delegate token): `acceptMembership(conn, capabilityUrl,
    { scopeStreamId, grantedScopes? })`, `declineMembership`, `listMembers(conn)` (identity only,
    never the member's endpoint), `revokeMembership(conn, { membershipAccessId, scopeStreamId })`,
    `listSweeps` and `getSweepStatus` (what an offboarding sweep deleted and its residuals).
  - `ET_MEMBER_ACCESS` (`consent/member-access-cmc`) and `ET_MEMBER_REVOKE`
    (`consent/member-revoke-cmc`).
  - `errorIds`: the 16 membership reasons the server emits (`MEMBER_ACCESS_*`,
    `MEMBERSHIP_PERMISSIONS_INVALID`, `MEMBER_STAMP_INVALID`, `MEMBER_REVOKE_RESIDUAL`,
    `MEMBER_CHANNEL_NOT_SUPPORTED`) and three produced by this package only:
    `MEMBER_ACCESS_UNSUPPORTED` (the group's core answered without an access),
    `MEMBER_ACCESS_TOKEN_MISSING` (the access was created but the answer arrived without its
    token: ask again) and `MEMBERSHIP_OFFER_EXPECTED` (`acceptMembership` given an ordinary offer).
  - Types: `MembershipRequest`, `MemberAccess`, `MemberRecord`, `MembershipApprovedBy`
    (`{ delegate: { username, hostSlug? }, relId }`), `SweepRecord`, `SweepReason`, `SweepStatus`
    (`'pending' | 'delivered' | 'completed' | 'failed'`).
  - `SweepReason` includes `'vanished'`: the membership access was found gone by the server's
    periodic check while accesses minted for the member remained.
  - `SweepRecord.uncovered` (`string[]`, empty unless set): on a `'narrowed'` sweep caused by the
    deletion of a team stream, the stream(s) deleted.
  - A `requestMemberAccess` refusal keeps the server's `error.data` on
    `err.cause.innerObject.data`: `cmc-member-access-relationship-not-found` with
    `data.reason: 'offer-not-found'` means the group's invite to that patient was deleted (invite
    the patient again).
- **`@pryv/cmc` `errorIds`: `OFFER_STREAM_NOT_OFFERABLE`** (`'cmc-offer-stream-not-offerable'`,
  reported on the accept trigger: an offer asks a stream the server manages on the accepter's
  account: the inbox, the internal subtree, a chats / collectors leaf, the `:_cmc:apps` root;
  distinct from `OFFER_INVALID_PERMISSIONS`) **and `INVALIDATE_LINK_SCOPE_MISMATCH`**
  (`'cmc-invalidate-link-scope-mismatch'`, `consent/invalidate-link-cmc` written on a stream that
  does not hold the invite it names).
- **`@pryv/cmc` `revocationFromEvent()` returns `revokedAt`**: when the withdrawing side issued the
  revoke (seconds; `null` from a peer that does not stamp it). A notice re-sent late that names an
  earlier accept than the current relationship's tears nothing down on the receiving server, and
  accesses created after `revokedAt` are kept: `revokedAccessIds` stays the list to act on.
- **`@pryv/cmc` `revocationFromEvent()` returns `superseded`** (`'relationship-re-established'`
  or `null`): the receiving server dropped a late notice because the relationship was
  re-established since and nothing was torn down. Such an arrival is informational: keep your
  endpoints. `revocationMatches()` returns false for a superseded record, so an app acting on a
  match no longer drops endpoints that still work. Type: `CmcRevocationRecord.superseded`.
- **`@pryv/cmc` `readOffer()` returns `accessType`** (`'shared'` or `'app'`: an `'app'` grant is
  delegable, which a consent screen should say), **`membership`** and **`allowUserChoice`** (always
  true for a membership offer). The typings already declared `allowUserChoice`; the value was not
  returned.
- **`@pryv/cmc` `acceptInvite()` takes `grantedPermissions`** to grant a subset of an offer that
  allows it.
- Types: `createInvite` declares `accessType`. `readOffer()`'s `allowUserChoice` is now always
  present (`boolean`, was optional): a hand-built value of that type (a test mock) must set it.

### Fixed

- **`@pryv/cmc` `createInvite()` sends `allowUserChoice`.** The option was declared in the typings
  but dropped, so every invite was all or nothing.
- **`@pryv/cmc` typings: `proposeScopeUpdate` no longer declares `allowUserChoice`.** It was never
  sent and the server does not read it on a scope request, which is answered as a whole.

## 3.17.2 - 2026-10-12

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption` 3.17.2 (the
fix is in `pryv`; the others follow the version line); `@pryv/cmc` unchanged (3.20.0).

### Fixed

- `Connection.getEventsStreamed` waits for an async `forEachEvent` callback (one returning a
  promise, such as `@pryv/encryption`'s `EventsCipher.wrapForEachEvent`): it resolves once every
  callback has settled and rejects if one rejects. Before, it resolved while decryptions were still
  pending, so events could be missing from what the caller had collected, and a failing callback
  surfaced as an unhandled rejection. `StreamedEventsHandler` may return a promise.
- Types: `StreamedEventsResult.eventDeletionsCount` (was misspelt `eventsDeletionsCount`; the
  runtime key is unchanged).

### Changed

- Types: `Permission.feature` lists `selfRevoke`, `secretSharing` and `webhooks` (open-pryv.io
  2.0.0-rc.45 adds the `webhooks` feature permission), and `Permission.setting` accepts `allowed`
  next to `forbidden`.

## 3.17.1 - 2026-10-09

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption` 3.17.1
(the fix below is in `pryv` and `@pryv/socket.io`; the others follow the version line) and
`@pryv/cmc` 3.20.0 (its error-id catalogue below).

### Added

- **`@pryv/cmc` `errorIds`** now mirror every reason the server's cmc plugin emits: 16 ids were
  missing (among them `PROTECTED_EVENT_WRITE` `'cmc-protected-event-write'`, answered by
  open-pryv.io 2.0.0-rc.43 or later when an app or shared access writes a protocol record outside
  the plugin's paths, `ACCEPT_REQUIRES_PERSONAL_TOKEN`, `GRANTED_PERMISSIONS_NOT_SUBSET`, the
  `REVOKE_*` reasons and `USER_CHOICE_NOT_ALLOWED`). The type declarations also gain the 6 ids the
  JavaScript catalogue already had (`CHAT_DISABLED`, `SYSTEM_MESSAGING_DISABLED`,
  `CLIENTDATA_CMC_FORBIDDEN`, `RESERVED_STREAM_UNDELETABLE`, `COUNTERPARTY_IDENTITY_MISSING`,
  `HANDLER_MISSING_CAPABILITY_ID`).

### Fixed

- **`pryv` `Connection.api()` no longer posts a trailing empty batch.** When the number of calls
  was an exact multiple of `options.chunkSize` (or zero), one extra empty `POST /` went to the
  server and the progress callback reported 100 twice (or `NaN` for an empty list). `api([])` now
  resolves with `[]` without a request. The same applies to `connection.socket.api()`
  (`@pryv/socket.io`), which shares the batching. A `chunkSize` that is not a positive integer
  is now refused with an error; it used to loop forever.

## 3.17.0 - 2026-10-07

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption` 3.17.0
(`@pryv/cmc` unchanged at 3.19.0). Apps that sign in with the button or `setupAuth` need no change.

### Fixed

- **`pryv` sign-in cookies are written for the whole site (`path=/`), for the exact host, and with
  `Secure` on https (issue #74).** They were written for the path of the page on which the sign-in,
  or the automatic sign-in on page load, happened. An app served on several paths (a single-page app
  whose server answers deep links, a page opened as `/app/` and as `/app/index.html`) then held
  several copies of `pryv-libjs-<appId>` and `pryv-libjs-<appId>-profiles`: `CookieUtils.get()`
  returned nothing and the next load started signed out, and "Log out" on a deep route removed only
  that route's copy, so the user was signed in again on the next load. The cookies also carried a
  `Domain` attribute, which sent them, and the access token they hold, to every subdomain of the
  app's host.
  - `CookieUtils.get()` reads the site-wide copy when several are sent, and returns `undefined`
    instead of throwing on a value it cannot read.
  - `CookieUtils.set()` and `del()` remove the copies older versions left on the current page's
    path and its parents; `del()` removes the site-wide copy from any page.
  - New `authSettings.cookiePath` (default `'/'`) scopes the sign-in to a sub-path. Two
    deployments of the same app id on one host stay apart only when each has its own sub-path
    (a cookie for `/` is sent to every path). `CookieUtils.set(key, value, expireInDays,
    options)` and `CookieUtils.del(key, options)` take `{ path, secure, sameSite, domain }`.
  - Apps that call `CookieUtils` directly get the new defaults; pass `{ path }` to keep a cookie
    scoped to a path.

## 3.19.0 - 2026-10-06

`@pryv/cmc` 3.19.0 only (the other packages are unchanged at 3.16.0).

### Added

- **`@pryv/cmc` `errorIds.SELF_ACCEPT_FORBIDDEN`** (`'cmc-self-accept-forbidden'`, open-pryv.io
  issue #150): `acceptInvite` throws a `CmcError` with this id when the accepting account made the
  offer itself (open-pryv.io 2.0.0-rc.38 or later refuses it).

### Documentation

- **`@pryv/cmc` README, features negotiation:** a relationship's `features` are resolved by the
  server from the offer (open-pryv.io 2.0.0-rc.38 or later); a relationship without chat has no
  chat stream.

## 3.16.0 - 2026-10-05

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.16.0; `@pryv/cmc` 3.18.0. The `actAsManagedOnly` and `cmcInvites[].accessName` fields and the
recorded consent withdrawals need open-pryv.io 2.0.0-rc.36 or later.

### Added

- **`authRequest.actAsManagedOnly`** (open-pryv.io issue #148): `true` asks that the access be
  granted for an account the user manages through account delegation, never for the signed-in
  account itself. It requires `actAs: 'allow'` or a username; a core refuses it with
  `actAs: 'deny'` or without `actAs`. `service.startAccessRequest` returns the core's echo
  (`actAsManagedOnly: true`), the detection signal, and the NEED_SIGNIN state is typed with it.
  The sign-in button leaves the field out of any request it sends with `actAs: 'deny'` (a switch
  back to the signed-in account sends it, and so does an app that configures `actAs: 'deny'`);
  `service.startAccessRequest` sends what it is given. The auth page enforces it, not the core. Needs an open-pryv.io release
  that supports it: an older core drops the field (no echo) and the auth page then behaves per
  `actAs` alone.
- **`cmcInvites[].accessName`** (types only, open-pryv.io issue #147): an invite of an
  authorisation request may name the data grant the user mints when accepting it (1 to 256
  characters), echoed with the invite. Needs an open-pryv.io release that supports it: an older
  core refuses the whole request with `400 invalid-parameters`.
- **`@pryv/cmc`: `listAcceptedRelationships` records carry `withdrawal`** (open-pryv.io issue
  #146): `{ at, by, accessId?, revokeEventId?, relId? }` as the server stamps it on the accept
  event when the relationship ends, `null` while it is active. New option `includeWithdrawn`
  (default `false`). Typings: `RelationshipWithdrawal`.

### Changed

- **`@pryv/cmc`: `listAcceptedRelationships` no longer lists ended relationships by default**
  (behaviour change, open-pryv.io issue #146). An accept event whose `content.withdrawal` is set
  (the data grant was deleted, a revoke by either side, a delegation detach) is left out; pass
  `includeWithdrawn: true` to list it. This needs a core that records withdrawals on every
  teardown path (an open-pryv.io release with issue #146 fixed; earlier cores stamp only a
  delegation detach), so on an older core ended relationships still look active. The filter is
  applied after reading: `limit` still counts withdrawn events. Accept events are not filtered on
  `status` (an accept whose delivery failed is still listed, as before).

### Fixed

- **A refused sign-in now emits the `REFUSED` state** (issue #72), with the auth page's `reasonId`
  and `message` and the `serviceInfo`, on both the popup and the redirect paths. An app can tell
  "the person cancelled" (`REFUSED_BY_USER`) from "declined a mandatory consent"
  (`REFUSED_MANDATORY_CONSENT`) or "the consent could not be recorded"
  (`MANDATORY_CONSENT_FAILED`). `REFUSED` is followed by `INITIALIZED`, so the sign-in button
  resets as before and a listener that only waits for `INITIALIZED` is unaffected. A custom
  `loginButton` implementation receives `REFUSED` too and may ignore it (`INITIALIZED` follows).
  A refused account switch still returns to the previous account without `REFUSED`.
- **The `ACCEPTED` state of a popup sign-in keeps `cmcInvites` and `delegation`** (issue #72):
  the narrowed state handed to `onStateChange` dropped them, so an app saw the invite outcomes
  on a phone (redirect) but not on desktop (popup). Neither carries a credential; `username`,
  `token` and `apiEndpoint` still stay inside the library.
- **Typings: the `REFUSED` state declares `reasonId`**, as the platform sends it, instead of
  `reasonID` (never emitted).
- **Typings compile without `skipLibCheck`.** `@pryv/socket.io` declared a second `Connection`
  class in `pryv` (error "Duplicate identifier 'Connection'" in an app that checks declaration
  files, the TypeScript default); it is now an interface merged into the class, with
  `connection.socket` typed as before. `@pryv/monitor`: the default export returned
  `typeof pryv.Monitor`, which does not exist (now `typeof Monitor`), and the `Monitor`
  constructor named an undeclared `APIEndpoint` type (now `string`). `just typecheck` now also
  checks the published declaration files, strict and without `skipLibCheck`.
- **A sign-in button click no longer leaves an unhandled promise rejection** when the access
  request fails (the failure was already shown as the `ERROR` state) or when, from `ERROR`, the
  re-initialization fails: that failure is now shown as the `ERROR` state too (message
  `'Initializing'`) instead of leaving the button on `LOADING`. `handleClick()` still rejects in
  the second case, for a caller that awaits it. A failure that no state shows is logged
  (`console.warn`) instead. `handleClick()` on `REFUSED` (from a listener, before the reset to
  `INITIALIZED`) starts a new request, as on `INITIALIZED`, instead of logging "Unhandled action".
- **A failure in a later round of the sign-in poll now ends in the `ERROR` state** (message
  `'Error while polling for auth request'`, or the previous account for an account switch)
  instead of an unhandled promise rejection with the button left on `NEED_SIGNIN`. The same holds
  for the first round of a request started by a sign-in button click; called directly,
  `startAuthRequest()` still rejects on a first-round failure.
- **A popup sign-in poll answer without a `status`** (an unknown or expired key, a server error
  body, no body) now ends in the `ERROR` state (message `'Cannot fetch result'`, `error` the
  answer's `error`), as the redirect path already did. It was handed to the listeners as a state
  with no status (or, with no body, ended in an unhandled rejection), and the button stayed on
  its sign-in label.
- **Typings: the `ACCEPTED` state declares `apiEndpoint` and `username` optional**, as an
  `onStateChange` listener receives it: after a popup sign-in the state carries `key` (use
  `connectFromKey(key, serviceInfoUrl)`) and neither field; they are present only when the account
  comes from stored credentials or from the return of a sign-in by redirection. TypeScript apps
  reading them now get `string | undefined` and may need a check.
- **`@pryv/cmc` typings: `RelationshipRecord.features` is `{ chat, systemMessaging }`**, as
  `listAcceptedRelationships` returns it, instead of `{ chat, system }`, and
  `RelationshipRecord.counterparty` includes the `{ apiEndpoint }` form it returns for an accept
  event written before `content.from` existed. The README example of
  `listAcceptedRelationships` passes `scopeStreamId` (it showed an `appCode` option the function
  does not have).

## 3.15.0 - 2026-10-02

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.15.0; `@pryv/cmc` unchanged (3.17.1).

### Added

- **`authRequest.cmcInvites`** (types `AuthRequestCmcInvite`, `AuthCmcInvite`,
  `AuthCmcInviteOutcome`): cross-account messaging invites the user answers in the same sign-in
  (open-pryv.io 2.0.0-rc.32 or later). `service.startAccessRequest` returns the core's echo
  (`cmcInvites`) like `consent`, the detection signal; the NEED_SIGNIN and ACCEPTED states are
  typed with the invites and the auth page's outcomes (one per invite, a hint).
- **`@pryv/delegation`: `detachDelegate(username, { keepAccessIds })`** passes the consent grants
  the account owner keeps (open-pryv.io 2.0.0-rc.31 or later); an empty list sends nothing.

### Changed

- **`PryvError.innerObject` and `PryvError.response` are no longer enumerable.** They stay
  readable and writable, but `console.log(err)` / `util.inspect(err)` no longer print the raw
  platform answer they hold, and a spread (`{ ...err }`) or `Object.keys(err)` no longer includes
  them: read them by name. The same holds for **`MfaRequiredError.mfaToken`**.

## @pryv/cmc 3.17.1 - 2026-09-30

`@pryv/cmc` 3.17.1 only (documentation); published together with the other packages at
3.14.2.

### Changed

- **`@pryv/cmc` docs: the example `authUrl` points at `https://account.pryv.me`**, the
  reference account app on its own origin (README and the `acceptInvite` JSDoc).

## 3.14.2 - 2026-09-30

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.14.2; `@pryv/cmc` unchanged (3.17.0). 3.14.0 and 3.14.1 were not published on
their own: 3.14.2 is the first published version carrying their changes (below).

### Security

- **`Connection.apiOne()` errors no longer carry the call's params in their
  message.** The message embedded the params as JSON, so a failed call leaked
  what it was sent (a password to `auth.login` or a managed-account creation, a
  token, personal data) into error text, which apps log or show on screen. The
  message now names the method and the server's error id and message
  (`Error for api method: "<method>" >> <id>: <message>`), or says which expected
  key is missing, without dumping the result either. The full server error (or
  result) is unchanged on the error's `innerObject`. Code that parsed the old
  message text should read `innerObject` instead. `@pryv/delegation` errors,
  which reused that message (a managed-account creation carries a password),
  are clean with it. The two `api()` errors for an answer that breaks the batch
  protocol no longer print the answer either (its results can hold tokens); they
  are now `PryvError`s with the answer on `innerObject`. Likewise `Service.login`,
  `Service.mfaVerify` and `Service.startAccessRequest` no longer print a malformed
  answer in their error (it rides on `innerObject`), and a refused access request
  started by the sign-in button now fails with a `PryvError` carrying the
  server's message, `id` and `status` (the answer on `response.body`) instead of
  an `Error` whose message held the whole answer, which echoes the request's
  permissions and data. The button's check of a stored account's access and
  `@pryv/monitor`'s stream refresh no longer print the server's answer either
  (it rides on `innerObject`).

### Fixed

- **Typings: `authRequest.authUrl` is declared** ([lib-js#71](https://github.com/pryv/lib-js/issues/71)).
  The access request forwards it to the platform, which honours it when it matches
  `access:trustedAuthUrls` (an app's own auth page, with query parameters such as a
  `username` hint or `backUrl` / `backLabel`); TypeScript callers no longer need a cast.
  The `returnURL` half of that issue shipped in 3.14.0 (below).
- **`connectFromKey(key)` and `pollAccessRequest(key)` reach the core holding the
  auth request on a multi-core platform.** A pending auth request lives on the
  core that created it, and the server answers with a poll URL on that core, but
  polling by key built `access + key`, which may reach another core and answer
  `unknown-access-key`. Polling by key now uses the poll URL the server issued
  when this process started the request (`startAccessRequest`, the sign-in button,
  or its redirect return), and falls back to `access + key` only for a key it never
  saw. Passing the full poll URL keeps working as before and stays the most robust
  choice across pages.
- **Sign-in button: an account switch by redirection that is refused or fails
  stays on the account already signed in**, as the popup path does, instead of
  dropping to the sign-in button or an error while the cookie still held that
  account. The state is left as it is (no second `AUTHORIZED`), and the outcome
  is logged in the console, on this path and on the popup path's switch. A stray
  sign-in link opened on a signed-in page also keeps the account (it is still
  ignored, and logged).

## 3.14.1 - 2026-09-29

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.14.1; `@pryv/cmc` unchanged (3.17.0). Security release. 3.14.0 was not published
on its own: 3.14.1 is the first published version carrying the 3.14.0 changes below.

### Security

- **The sign-in button finishes a sign-in by redirection only for the auth
  request it started on this page.** On every page load the button read a poll
  URL (`pryvPoll` / `prYvpoll`) or key (`pryvKey` / `prYvkey`) from the page's
  query string, fetched it and trusted the answer, whatever the page's
  `returnURL` setting. A crafted link could therefore sign the page in with an
  account and an `apiEndpoint` of someone else's choosing (a foreign host, or a
  real account that is not the visitor's), saved in the sign-in cookie, so the
  app could then send the visitor's data there. Before navigating to the auth
  page, the button now keeps the request's key and the poll URL the server gave
  for it in `sessionStorage` (this tab and origin only); on the way back it
  accepts only that key and fetches only that poll URL, never one taken from the
  page URL. Any other return ends in `ERROR` (`error.id`
  `'unexpected-auth-return'`) without a request, a cookie write or a sign-in.
  ⚑ Apps that start the auth request outside the button (their own `POST` to the
  access URL, or `Service.startAccessRequest`) and relied on the button to finish
  it on the returning page now get that `ERROR`: finish the sign-in yourself by
  polling the `poll` URL your access request returned
  (`Service.pollAccessRequest(pollUrl)`), or with `Service.connectFromKey(key)`
  on a single-core platform (it polls the access URL, which may not reach the
  right core on a multi-core platform). A return that lands in another tab or
  on another origin than the page that started the sign-in is refused too.
  After a sign-in by redirection the auth page URL is known again, so "Manage my
  account" finds the account app as after a popup sign-in.

### Fixed

- **Sign-in button: a click in `ERROR` starts over** (re-initializes: stored
  sign-in or the sign-in button) instead of doing nothing until a reload.
- **Sign-in button: one-shot `prYv*` parameters left without a key** (for
  example only `prYvstatus`) are removed from the page URL.
- **`utils.getQueryParamsFromURL` no longer throws on a malformed escape** (a
  `%` not followed by two hex digits): the raw value is kept, so such a page URL
  no longer makes the sign-in button's `init()` fail.

## 3.14.0 - 2026-09-29

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.14.0; `@pryv/cmc` unchanged (3.17.0). Minor: two never-read keys leave the typings
(see Removed).

### Fixed

- **Sign-in by redirection (`authRequest.returnURL`) works again against a core
  that honours `credentialHandoff`** ([open-pryv.io#140](https://github.com/pryv/open-pryv.io/issues/140)).
  Since 3.13.0 the one-time credential hand-off (the default) was redeemed on the
  popup path only: returning from a redirect ended in `AUTHORIZED` with a
  token-less `apiEndpoint`, which was also saved in the sign-in cookie, so every
  later page load signed back into a session the API refused. The redirect return
  now redeems the hand-off like the popup path (under the flow's poll key, so a
  sign-out clears the cached credential) and ends in `ERROR` ("Credential
  hand-off failed") instead of a token-less `AUTHORIZED` when it cannot. The
  button never stores a sign-in without a token, and token-less sign-ins already
  saved by 3.13.0 are forgotten on the next page load (the button shows the
  sign-in again instead of a session the API refuses). A refused request now
  returns to the sign-in button, and an unknown or expired key shows an error,
  on the redirect return as on the popup path.
  ⚑ **The `AUTHORIZED` state your `onStateChange` receives differs by path, as
  before:** the popup path gives `{ status, id, key }` (use `connectFromKey`),
  the redirect return gives the legacy state with `username` and a
  token-bearing `apiEndpoint` and no `key`. Since `'auto#'` (the default) now
  redirects on phones and tablets (below), an app on default settings sees both
  shapes depending on the device: handle both, e.g.
  `state.key ? connectFromKey(state.key, url) : new Connection(state.apiEndpoint)`.
- **`returnURL: 'auto#'` (the default) redirects on phones and tablets as
  documented** ([open-pryv.io#142](https://github.com/pryv/open-pryv.io/issues/142)).
  `getReturnURL` never read the browser's `navigator`, so every device got the
  popup. Mobile sign-ins with the default settings now use the redirect flow,
  which is why this ships together with the fix above.
- **Typings: `authRequest.returnURL`** ([open-pryv.io#141](https://github.com/pryv/open-pryv.io/issues/141)).
  `AuthSettings` declares the key the library reads, `authRequest.returnURL?:
  string | false`, with its `'auto#'` / `'self#'` / URL values documented; the
  `NEED_SIGNIN` state declares `returnURL` (was `returnUrl`). The declarations
  now also compile with `skipLibCheck: false` (`PryvError.name` is `string`, so
  subclasses such as `MfaRequiredError` no longer fail with TS2416).

### Removed

- **Typings: `authRequest.returnUrl` and the top-level `AuthSettings.returnURL`.**
  Neither was ever read: setting them silently kept the popup flow. TypeScript
  code that sets them stops compiling; use `authRequest.returnURL`.

## @pryv/cmc 3.17.0 — 2026-09-25

`@pryv/cmc` 3.17.0 only; `pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation`
and `@pryv/encryption` unchanged (3.13.0). Minor: a public result type loses a property
(see Removed).

### Security

- **`@pryv/cmc`: the popup hand-offs only trust the popup they opened.**
  `requestAccept` and `requestScopeUpdate` (popup mode) accepted any
  `cmc-accept-result` / `cmc-scope-update-result` message posted to the window,
  so another window or frame could resolve the call with a forged result. A
  result is now accepted only when the message's `source` is the popup window the
  call opened; other messages are ignored. The origin is not compared to
  `authUrl` by default, so account apps that redirect to another origin keep
  working. The source check proves which window posted, not what it displays (a
  popup navigated to hostile content still passes), so pass the new
  `expectedOrigin` option whenever the account app's origin is known: any
  absolute URL, reduced to its origin; an unparsable value rejects with
  `cmc-invalid-expected-origin`.

### Removed

- **`@pryv/cmc`: `dataGrantApiEndpoint` is removed from the accept results.**
  `acceptInvite` and `requestAccept` no longer promise it: the server stores the
  accept record without the access token, so no accepter-side result can carry one,
  and the field was always `undefined` with the shipped hand-off page. It is removed
  from the typings, the JSDoc and the README, and `requestAccept` no longer forwards
  it from the hand-off page. The accept hand-off result is `{ ok, acceptEventId }`
  (with `reason` on failure). TypeScript code reading `result.dataGrantApiEndpoint`
  stops compiling: switch to `waitForAccept` on the requester's connection, which
  returns the data-grant endpoint as `grantedAccessApiEndpoint`.

### Fixed

- **`@pryv/cmc` typings: the non-waiting `acceptInvite` result** (with
  `waitForCompletion: false`) declares the `counterparty` and `features` it returns,
  and its `status` as the trigger's current status.

## 3.13.0 — 2026-09-18

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.13.0; `@pryv/cmc` unchanged (3.16.1, test changes only).

### Changed

- **The signed-in sign-in button opens an account menu instead of a logout
  confirmation.** It shows the signed-in username, the service and the app id,
  **Manage my account** (opens the platform's account app in a new tab) and **Log
  out**. `SIGNOUT` is now emitted when "Log out" is chosen, no longer on the click
  itself. Set `authSettings.menu: false` to keep the previous flow (SIGNOUT on
  click, then a "Log out?" question, now asked in a built-in dialog: the button
  no longer calls `window.confirm()`; cancelling it re-initializes the controller
  from the stored credentials, so listeners see `LOADING` then `AUTHORIZED`);
  `authSettings.menu.hide` hides entries. The account app URL comes from
  `authSettings.accountUrl`, the service's `account`, or the auth page URL of the
  sign-in (kept with the stored credentials as `authUrl`, without its query, so it
  survives a reload).
- **The sign-in button remembers several accounts per app.** The default button keeps
  the remembered accounts (most recently used first, at most `authSettings.maxProfiles`,
  default 5) in a second cookie, `pryv-libjs-<appId>-profiles`; the usual cookie holds
  only the active account (and is removed when none is active), so older versions read
  it as before and never mistake the list for a signed-in account. The least recently
  used accounts are forgotten first when the list would not fit in a cookie. The account menu lists them under "Use this app for",
  switches without a sign-in when the stored access is still valid, marks an account
  whose access was revoked (e.g. by a delegation detach) as "no longer available" and
  asks for it again. On platforms with account delegation it offers "Another
  account..." (the sign-in popup then offers the accounts the user controls). An
  access granted for a controlled account is labelled `kim (via parent)`, and the
  menu offers "Switch back to parent". "Log out" logs out of the active account only
  and keeps the others; "Log out of all accounts" (shown when several are remembered)
  forgets them all.

### Added

- New `SWITCHING` state (`{ from, to }`) at the start of an account switch, followed by
  `ACCEPTED`, or by the previous account's `ACCEPTED` when the switch sign-in is refused.
  Listeners that ignore it see the usual `NEED_SIGNIN` then `ACCEPTED` sequence.
  An `ACCEPTED` reached without a sign-in (switch to a remembered account, return
  to the previous one) has no `key` and carries the stored `username` and
  `apiEndpoint`, like the sign-in from stored credentials on page load.
- `AuthController.switchTo(username | null)` (`null`: the user's own account),
  `addAccount()`, `profiles()`, `currentProfile()`, `signOut({ all })`;
  `authSettings.authRequest.actAs` (`'allow'`, `'deny'` or a username to preselect)
  is sent with the auth request; `authSettings.maxProfiles`; menu entry `switch`
  (hide with `menu.hide: ['switch']`). The `ACCEPTED` state carries a `profile`
  (`{ username, actingAs? }`) for the button; external `onStateChange` listeners keep
  the narrowed shape.
- `@pryv/delegation`: `errorIds.GRANT_REQUIRES_OWNER` (`delegation-grant-requires-owner`,
  returned when a delegate token or an access granted through a delegation tries to
  accept, update or request a CMC consent on the controlled account). `pryv` typings:
  `AccessInfo.delegation`.
- Button messages `LOGOUT_ALL`, `MANAGE_ACCOUNT_OF`, `USE_FOR`, `ME`, `VIA`,
  `ACTING_AS`, `SWITCH_BACK`, `SWITCHING`, `OTHER_ACCOUNT`, `UNAVAILABLE` (`en`, `fr`).
- **Credential hand-off by one-time shared secret.** The auth-request flow now
  requests `credentialHandoff: 'shared-secret'` by default: the token is
  delivered through a one-time secret on the user's core instead of being
  returned in the ACCEPTED poll. `connectFromKey` transparently redeems it
  (caching the result keyed by the poll key, so it is safe to call more than
  once), and the `LoginButton` / cookie autologin path is unchanged (the
  controller redeems the secret and stores the usual `apiEndpoint`). Opt out
  with `authRequest.credentialHandoff: 'inline'`; an older core ignores the
  field and delivers inline. A hand-off retrieve that finds the secret already
  consumed throws a `PryvError` (id `credential-handoff-failed`) — restart the
  auth request.
- `AuthController.signOut()`, `openAccountApp()` and `accountUrl()`; optional
  `showMenu()` on custom buttons; `ServiceInfo.account` and
  `ServiceInfo.features.delegation` typings.
- Button messages `MENU_TITLE`, `LOGOUT`, `MANAGE_ACCOUNT`, `APP`, `CLOSE`, `CANCEL`
  (`en`, `fr`). A service's message definitions now override the defaults key by key, so
  keys it does not define keep their default text.

### Fixed

- A cancelled logout no longer leaves the sign-in button inert until a page reload
  (the controller stayed in `SIGNOUT`). The service's button stylesheet is added to
  the page once, not again on every re-initialization.
- An auth request replaced by a newer one, stopped (`stopAuthRequest()`), a log out or
  a re-initialization no longer changes the state when its poll answers later.
- The account menu no longer closes when a text selection started inside it ends
  outside it. A failed re-initialization after a dismissed "Log out?" no longer
  leaves an unhandled promise rejection.
- The in-browser test page declares UTF-8 (a non-ASCII passphrase in the encryption
  test vectors was decoded wrongly), and now also runs the `@pryv/cmc`,
  `@pryv/delegation`, sign-in button, cookie and message suites.

## 3.12.1 — 2026-09-18

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.12.1; `@pryv/cmc` unchanged (3.16.1).

### Fixed

- `just build` on a clean `dist/` no longer fails: the browser test bundle, which copies
  `dist/pryv.js`, now waits for the ES5 build that emits it. `connectFromKey` documentation
  describes the server retention window of a decided access request.
- `LoginButton`: confirming a sign-out now waits for the controller to re-initialise before
  the state handler returns. The re-init used to run in the background; after loading the
  service assets it resumed and consumed whatever poll URL the page showed by then, so it
  could race a sign-in in progress (and made a test fail intermittently on CI).
- `just test <component> --grep "A|B"`: parameters reach mocha verbatim instead of being
  split by the shell.

## 3.12.0 — 2026-09-17

`pryv`, `@pryv/socket.io`, `@pryv/monitor`, `@pryv/delegation` and `@pryv/encryption`
3.12.0; `@pryv/cmc` 3.16.1 (typings only).

### Added

- **Auth requests can say how the consent screen should present each
  permission.** `authRequest.consent` carries three things beside the plain
  `requestedPermissions`: `allowUserChoice` (false by default, meaning the user
  may only accept the whole set or deny), `mandatory` (ids the user cannot
  leave out) and `optIn` (ids offered NOT pre-selected, so the user has to
  choose them). An id in neither list is optional and shown pre-selected.

  The ids are a stream permission's `streamId` or a feature permission's
  `feature`. The annotations travel beside the entries, never inside them,
  because the API rejects unknown per-entry fields.

  ```js
  authRequest: {
    requestingAppId: 'my-app',
    requestedPermissions: [
      { streamId: 'diary', defaultName: 'Journal', level: 'read' },
      { streamId: 'location', defaultName: 'Location', level: 'read' }
    ],
    consent: { allowUserChoice: true, mandatory: ['diary'], optIn: ['location'] }
  }
  ```

  `Service.startAccessRequest` posts the object untouched and returns the
  resolved consent form as `consent` when the core understood it. A core that
  predates this ignores the field and answers without it, so the consent falls
  back to all-or-nothing rather than failing, and the absence of `consent` in
  the answer is how an app detects that.

### Fixed

- **`@pryv/cmc` typings caught up with the server.** The offer shapes
  (`createInvite`, `proposeScopeUpdate`, `readOffer`) were missing
  `allowUserChoice` and the per-entry `mandatory` annotation, although the
  server has enforced both since 2026-07. They now use a dedicated
  `OfferedPermission` type that also carries `optIn`. Typings only: no
  behaviour change.

## @pryv/cmc 3.16.0

Only `@pryv/cmc` is released; `pryv`, `@pryv/socket.io` and `@pryv/monitor` are unchanged.

### Added

- `listInviteAccepters(conn, { inviteEventId })` lists who has joined an invite and
  is still joined (`{ username, host, acceptedAt, backChannelAccessId, scopeStreamId }`),
  read from the requester's relationship accesses. Works for both modes; needs a
  token that can list accesses.
- `InviteRecord.backChannelAccessId`: the relationship's back-channel access once a
  single-use invite is accepted.

### Changed

- `getInviteStatus` / `listInvites` report the outcome a core now records on the
  request event: `accepted`, `refused` or `revoked` for single-use invites (with
  `counterparty` set from the accepter, or the refuser), `invalidated` for open-link
  invites. Against an older core an invite keeps reporting `pending` / `delivered`.

## @pryv/cmc 3.15.0 — 2026-09-17

Only `@pryv/cmc` is released; `pryv`, `@pryv/socket.io` and `@pryv/monitor` are unchanged.

### Added

- `createInvite({ mode: 'open-link', expiresAt: null })` requests a link without
  expiry; the result's `expiresAt` (and `InviteRecord.expiresAt`) is `null`.
  Open-link invites also accept any numeric `expiresAt` at least 60 s ahead, with
  no upper bound (single-use keeps [60 s, 30 d]). Against a core that predates
  these rules, `null` is minted with the 7-day default (check `expiresAt === null`
  when you rely on it) and an open-link value beyond 30 days is refused with
  `cmc-capability-ttl-out-of-range`. A core whose event-types catalogue predates
  1.1.2 refuses `null` outright with `invalid-parameters-format` at
  `#/request/expiresAt`.
- `errorIds.CAPABILITY_NO_EXPIRY_NOT_ALLOWED` (`cmc-capability-no-expiry-not-allowed`),
  and the missing `CAPABILITY_TTL_OUT_OF_RANGE` / `CAPABILITY_NO_EXPIRY_NOT_ALLOWED`
  entries in the TypeScript `errorIds` / `CmcErrorId` typings.

### Changed

- `createInvite` throws `CmcError` `cmc-capability-no-expiry-not-allowed` before
  writing anything when `expiresAt: null` is combined with `single-use`.
- `getInviteStatus` / `listInvites` now report `status: 'expired'` (declared, never
  set until now) when a pending or delivered invite's `expiresAt` is in the past,
  using the client clock. Invites without expiry never become `expired`.
- Against a core that ships the matching server fix, `acceptInvite` throws
  `CmcError` with a typed id where it used to throw a generic one: an expired or
  unknown capability URL gives `cmc-capability-invalid` (was
  `cmc-handler-offer-read-failed`), and a refusal by the capability itself gives
  `cmc-capability-consumed`, `cmc-capability-invalidated` or
  `cmc-capability-already-accepted-by-you` (was `cmc-handler-delivery-rejected`,
  with the id only in the error's detail).

## @pryv/cmc 3.14.0 — 2026-09-17

Only `@pryv/cmc` is released; `pryv`, `@pryv/socket.io` and `@pryv/monitor` are unchanged.

### Changed

- `@pryv/cmc` 3.14.0: scope updates now report what actually happened.
  - `proposeScopeUpdate` waits for delivery by default and returns
    `remoteScopeRequestEventId`: the request's id on the **user's** account.
    That is the id the user side must answer (`acceptScopeUpdate`, and the
    `scopeRequestEventId` of `requestScopeUpdateUrl` / `requestScopeUpdate`);
    the collector-side `scopeRequestEventId` cannot be answered.
    `waitForDelivery: false` restores the immediate return.
  - `acceptScopeUpdate` waits for the server's outcome and resolves only once
    the grant changed, with `dataGrantAccessId`, `newPermissions`, `status` and
    `peerNotified` (`false` when the grant changed but the collector could not
    be told yet). It throws `CmcError` when nothing was applied; against a
    server that does not apply approved requests the id is
    `cmc-scope-update-not-applied`. `refuseScopeUpdate` waits and throws the
    same way, except that a refusal the core recorded but could not deliver yet
    resolves with `peerNotified: false`. `waitForCompletion: false` opts out of
    waiting.
  - Waits default to 20 s, above the core's own delivery attempt (15 s). When a
    wait ends before the core recorded an outcome, `acceptScopeUpdate` /
    `refuseScopeUpdate` throw `cmc-scope-update-outcome-unknown` (not a failure:
    do not answer again) and `proposeScopeUpdate` throws
    `cmc-scope-request-delivery-pending` with `err.cause.scopeRequestEventId`.
  - `requestScopeUpdate` (popup) now forwards `peerNotified` from the page.
  - New `errorIds`: `SCOPE_REQUEST_NOT_FOUND`, `SCOPE_REQUEST_NOT_FROM_PEER`,
    `SCOPE_REQUEST_STREAM_MISMATCH`, `SCOPE_REQUEST_EXPIRED`,
    `SCOPE_REQUEST_ALREADY_ANSWERED`, `SCOPE_REQUEST_INVALID`,
    `SCOPE_UPDATE_TARGET_NOT_COUNTERPARTY`, `SCOPE_UPDATE_NOTHING_TO_APPLY`,
    `SCOPE_UPDATE_LOCAL_APPLY_FAILED`, `SCOPE_UPDATE_NOT_APPLIED`,
    `SCOPE_UPDATE_OUTCOME_UNKNOWN`, `SCOPE_REQUEST_DELIVERY_PENDING`.
  - Requires a Pryv.io core that applies approved scope requests (see the
    open-pryv.io changelog, issue #136).

## @pryv/cmc 3.13.0 — 2026-09-15

`@pryv/cmc@3.12.0` was published from a tree that did not yet carry the code the
bump was for: its tarball has none of the API below. It cannot be republished, so
this is the first version that actually ships it. 3.12.0 is deprecated on npm.

### Added

- `@pryv/delegation` — new opt-in companion component with account-delegation
  client helpers. `Delegation.fromConnection(conn)` wraps a personal
  `pryv.Connection` and exposes the `delegations.*` API family: a controlled
  account can `requestAttach` / `listDelegates` / `cancelInvite` /
  `detachDelegate`, and a delegate can `acceptAttach` / `refuseAttach` /
  `listControlled` / `dismissControlled` / `getToken` / `createAccount`.
  `openControlled(username)` is a one-call helper returning a ready
  `pryv.Connection` onto the controlled account. Failures carrying a
  `delegation-*` id surface as a typed `DelegationError` (`.id` matching the
  `errorIds` catalogue) — in particular `detachDelegate` distinctly reports
  `delegation-genuine-login-required` so a UI can prompt the account owner to
  log in directly.
- `@pryv/cmc`: `cmc.revocationFromEvent(event)` and
  `cmc.revocationMatches(record, relationship)` for handling a
  `consent/revoke-cmc` arrival. The event's `content.accessId` is the
  withdrawing side's access id on their own account and matches nothing
  locally; `revocationFromEvent` normalizes the arrival onto the handles the
  receiving account holds (`localAccessId`, `inviteEventId` /
  `offerEventId` / `acceptEventId`, `scopeStreamId`, and `revokedAccessIds`,
  the local accesses the server already deleted), surfacing the peer's id as
  `peerAccessId` so it is not mistaken for something to look up.
  `revocationMatches` lets the most specific identifier the two sides share
  decide (`accessId` → `acceptEventId` → `offerEventId` → `inviteEventId` →
  `scopeStreamId`) and does not fall through past it, with an optional
  `from: {username, host}` filter. That matters on an open (multi-use) invite
  link, where `inviteEventId` and `scopeStreamId` name the LINK rather than the
  subject and are therefore shared by every accepter: match on the
  per-relationship `accessId`, or add the `from` filter. Both helpers degrade
  rather than throw against a server that predates the receiver-side
  enrichment; `side` and `localAccessId` are then `null`, and an arrival from
  such a server may carry no identifier the caller shares at all.

### Fixed

- Browser auth: the state dispatched by `AuthController` is now the state being
  set, so a listener that synchronously changes the state mid-dispatch (the
  LoginButton's logout confirm re-initializing to INITIALIZED) can no longer make
  another listener receive the wrong state. Also register the LoginButton's state
  listener at most once per controller, so a re-login after logout no longer shows
  the confirm dialog multiple times. Fixes the logout signalling reported in #13.
- TypeScript: `connectFromKey` is now declared in `src/index.d.ts`. The
  module-level helper (`pryv.connectFromKey(key, serviceInfoUrl)` and the named
  `connectFromKey` export) plus `Service#connectFromKey(key)` shipped at runtime
  in 3.5.0 but were missing from the type declarations, so TypeScript consumers
  hit `TS2339` / `TS2614`. Declarations only; no runtime change (#70).

### Security

- Bumped the transitive `socket.io-parser` to 4.2.7, clearing a high-severity
  advisory (zero-attachment memory exhaustion, GHSA-2m8v-j782-fhvr) reached
  through `socket.io-client`. Lockfile only; no declared dependency range
  changed and there is no API change. It was the only advisory affecting the
  runtime dependency tree.

## [3.11.0] - 2026-09-02

### Added

- `MfaRequiredError.method` — when the platform signals MFA at login it now
  also reports which factor to prompt for: `'totp'` (an authenticator-app
  code) or `'sms'`. Apps can branch on `err.method` to render the right prompt
  (authenticator code vs SMS code); the field is `undefined` against older
  servers that do not send it, so existing handling is unaffected.

## [3.10.0] - 2026-07-23

### Added

- `@pryv/encryption` — new opt-in companion component for client-side
  encryption/decryption of events; the server only ever sees ciphertext.
  `Keyring` holds key material as a key/value store plus a pluggable chain of
  `async (method, keyRef, hint)` resolvers. `EventsCipher` encrypts
  (`encryptEvent`, `encryptEventContent` for update flows,
  `encryptAttachmentData`) and decrypts (`decryptEvent`, `decryptEvents`,
  `wrapForEachEvent` for `getEventsStreamed`, `decryptAttachmentData`).
  Passive event decryption never throws: on any failure the event is returned
  as-is; on success a new object carries the restored `type`/`content` plus a
  `decryptedFrom` back-reference (`stripDecrypted()` recovers the encrypted
  original before re-sending). Built-in methods: `aes-256-gcm` (symmetric,
  Web Crypto), `ecies-aes-256-gcm` (asymmetric, P-256 + HKDF + AES-GCM, with
  `generateKeyPair()`), and a decrypt-only reader for the legacy
  `aes-text-base64` format. Custom methods (including decrypt-only ones) plug
  in via `registerMethod()`. Attachments are encrypted with the same method
  and key as their event, stored as the method's raw payload byte layout.
  Isomorphic (Node ≥ 20 and browser); the corresponding `encrypted/*` event
  types are specified in the public event-types registry.

- `pryv.SharedSecrets` — hand a secret to a third party by one-time key instead
  of putting it in a URL. `create(connection, {ttl, title, onConsumed, secret,
  signature?})` returns the key once; `retrieve(apiEndpoint, key, {passphrase |
  verifierSecret})` redeems it without any token, since the redeemer has no
  credentials yet; `status(connection, key)` inspects without consuming. For an
  `hmac-sha256` signature the key material is generated client-side so the proof
  can be bound before the secret exists — the verifier secret never leaves the
  caller. Crypto goes through the Web Crypto API, so the same code runs in Node
  and in the browser bundle. Needs open-pryv.io with the shared-secrets endpoints.

- `@pryv/cmc` **3.9.1** — `createInvite(conn, { …, accessType })` now accepts an
  optional `accessType: 'shared' | 'app'` (default `shared`), passed through to
  the offer's `request.accessType`. `'app'` requests a delegable data-grant so
  the approved requester can `accesses.create` scoped sub-accesses (needs
  open-pryv.io ≥ 2.0.0-rc.9).

- DPoP (RFC 9449) client support *(shipped in 3.10.0; entry added
  retroactively)*. `new OAuth2Client({ ..., dpop: true })` generates a
  per-session ES256 key pair and binds the whole token chain to it: the code
  exchange and every refresh carry a DPoP proof, and the resulting
  `pryv.SignedConnection` (a `Connection` subclass, returned transparently by
  `handleCallback()`/`refresh()`) signs **every API call** with a fresh proof
  over the request method and URI. A server that ignores DPoP keeps working —
  the binding only takes effect when the token endpoint honours it. Isomorphic
  (Node ≥ 20 and browser, Web Crypto). Requires open-pryv.io with DPoP support
  on the server side.

## [3.8.1] - 2026-07-17

First published version carrying the OAuth2 client: the Added / Changed / Notes
entries below were first written under a second `3.8.0` heading, but 3.8.0 had
already been published on 2026-07-03 without them. Note that the Node floor
change ships in this patch release.

### Fixed

- `pryv.OAuth2Client.refresh()` is now production-safe against an always-rotating
  authorization server. Concurrent `refresh()` calls are serialized onto a single
  in-flight exchange, so a parallel caller is never rejected as token-reuse
  (`invalid_grant`). The rotated refresh token is now persisted BEFORE the
  `apiEndpoint` validation that can throw, so a validation failure (missing /
  momentarily `http:` endpoint) no longer strands the client on a dead token and
  permanently brick the session. Added a refresh-token persistence seam — a
  `refreshToken` constructor option, a `refreshToken` getter, and an
  `onTokenRotated` callback — so apps persist only the minimal secret across
  reloads instead of the whole `lastTokenResponse` blob.

### Added

- `pryv.OAuth2Client` — browser-side consumer of the OAuth2 authorization-code
  flow with PKCE. `redirectToAuthorize()` → (browser bounces through
  `/oauth2/authorize` and back to the redirect URI) → `handleCallback()`, which
  returns a ready `pryv.Connection`; `refresh()` swaps the refresh token for a
  fresh connection. The authorization-server endpoints are discovered via
  RFC 8414 (`<issuer>/.well-known/oauth-authorization-server`). The `scope`
  option carries a consent-offer reference (`cmc:<offer-name>`) registered on
  the OAuth client; the granted permission set is granular and the user may
  untick individual permissions on the consent screen.

### Changed

- **Node floor raised to `>= 20.19` (or `>= 22.12`).** `pryv` now depends on the
  ESM-only `oauth4webapi` package and loads it via `require(esm)`, which is
  unflagged only on those Node releases.

### Notes

- Bundlers: `oauth4webapi` is ESM and ships an `exports` field. Consumers who
  bundle `pryv` themselves need an `exports`-field-aware bundler
  (webpack 5 / vite / rollup / esbuild — all fine). webpack-4 / browserify users
  should consume the prebuilt `dist/` bundle instead.

## [3.8.0] - 2026-07-03

`pryv` + `@pryv/socket.io` + `@pryv/monitor` 3.8.0; ships alongside
`@pryv/cmc` 3.8.0/3.9.0 (versioned separately).

### Added

- Auth-completion URL params accept the modern lowercase form (`pryvKey` /
  `pryvPoll`) in addition to the legacy capital-Y form (`prYvkey` /
  `prYvpoll`, now documented as deprecated).
  `utils.cleanURLFromPrYvParams` strips both forms while preserving
  long-lived `pryv*` params (`pryvServiceInfoUrl`, `pryvApiEndpoint`).
- `@pryv/cmc` 3.8.0/3.9.0: `requestAccept` / `requestAcceptUrl` and
  `proposeScopeUpdate` → `requestScopeUpdate` / `requestScopeUpdateUrl`
  hand-offs for apps without a personal token (the server now gates
  `consent/accept-cmc` and `consent/scope-update-cmc` to personal tokens).

### Fixed

- Type declarations: the default export's `utils` type had drifted from the
  named `utils` export (the deprecated `extractTokenAndApiEndpoint` /
  `buildPryvApiEndpoint` aliases were missing), which made TypeScript reject
  `pryv` as an argument to add-on initializers such as
  `@pryv/socket.io`'s `extendPryvSocketIO(pryv)`. The default export now
  references the named export's type directly.
- `@pryv/socket.io` type declarations: added the missing `accessUpdated` and
  `notificationsChanged` event names and the `subscribe()` / `unsubscribe()` /
  `getSubscriptions()` method declarations (all present at runtime since
  3.7.0).
- `@pryv/socket.io` README: the accesses notification event is
  `accessesChanged` (the documented `accessChanged` never fired); documented
  the full event list.

## [3.7.1]

Patch release — email→username recovery on multi-node platforms.

### Fixed

- `Service.userIdForEmail`: follow the home-node redirect when the queried
  node does not host the account. On platforms that store identifiers
  pseudonymised, that node answers `307` with the home-node URL in a
  `{ server }` body; `userIdForEmail` now follows it so the cleartext username
  is returned transparently. `fetch` already follows redirects automatically;
  this also handles HTTP clients that do not.

## [3.7.0]

Scoped real-time notifications.

### Added

- `@pryv/socket.io`: `notificationsChanged` event + `subscribe()` /
  `unsubscribe()` / `getSubscriptions()` methods to register scoped
  notification subscriptions on a connection (each an `events.get`-shaped query
  of one resource kind: `events` / `streams` / `accesses`). Matched changes are
  delivered as a single `notificationsChanged({ keys })`.
- `@pryv/monitor`: the Socket update method now registers the monitor's scope
  with the server and refetches only on a matching notification. Falls back to
  the coarse `eventsChanged` / `streamsChanged` signals on servers without
  scoped-notification support, so existing behaviour is unchanged against older
  platforms.

Requires an open-pryv.io platform with scoped-notification support; against
older platforms the monitor transparently uses the coarse signals.

## [3.6.1]

Patch release — browser auth-flow cleanup and dependency hygiene. No API
changes.

### Fixed
- Browser: the `#?prYv…` redirect parameters (`prYvkey`, `prYvstatus`,
  `prYvpoll`, …) are now removed from the visible page URL once consumed
  after the auth redirect (`history.replaceState`, guarded for
  non-browser environments and a missing History API). They previously
  stayed in the address bar, leaked into bookmarks and copied links, and
  made downstream URL-handling bugs harder to diagnose.

### Maintenance
- Dev-dependency audit brought to zero vulnerabilities (overrides for
  transitive `diff` / `serialize-javascript`); type-check fixes.
- Removed the dead, non-exported `AuditLog` TypeScript type from
  `index.d.ts`. It described the response shape of the long-deprecated
  `GET /audit/logs` route (removed server-side); audit logs are read as
  regular events through `connection.get('events', …)` over `:_audit:`
  streams. No public API surface changes (the type was never exported).
- AGENTS.md added; publishing doc corrected (`just version` does not
  commit or tag).

## [3.6.0]

Adds support for the platform's content queries: `events.get` can now
filter on the JSON content of events. Purely additive — no breaking
changes. Platform support is required for the new query parameters
(advertised by `features.contentQueries` in service info); against
older platforms the parameters are rejected with a `400` and
`Service#supportsContentQueries()` returns `false`.

### Added
- `events.get` accepts `content` and `clientData` parameters — arrays
  of conditions (`{ path, eq|neq|in|exists|gt|gte|lt|lte|prefix }`) on
  dot-paths into the corresponding event field (or `$` for the root
  value of scalar content). Works in batch calls and
  `Connection#getEventsStreamed()`.
- `Connection#getLatestByContent(path, values, baseQuery?)` — returns a
  `Map` of value → latest matching event (one entry per value found).
  Typical form-prefill lookup ("latest assertion per code"); pages
  through results internally so it is correct regardless of the
  server's default page size. `baseQuery` (e.g. `streams`, `types`)
  passes through.
- `Service#supportsContentQueries()` — reads `features.contentQueries`
  from service info, so apps can pick a fallback path on platforms
  without content queries.
- TypeScript: `ContentQueryCondition` type; `content` / `clientData` on
  `EventQueryParams`; declarations for both new methods.

### Fixed
- URL encoding of structured query parameters in GET requests
  (`Connection#getEventsStreamed()`): object values and arrays
  containing objects (e.g. rich `streams` queries) are now sent as one
  JSON-encoded parameter instead of `[object Object]`.

## [3.5.0]

Narrows the auth-flow result surface and introduces a new
`pryv.connectFromKey(key, serviceInfoUrl)` helper. Calling apps that
read `state.apiEndpoint` from the `onStateChange` callback on a fresh
auth-flow result must migrate to the new helper; cookie-autologin
keeps working as before.

### Changed
- `onStateChange(state)` on `state.status === AUTHORIZED` reached
  through a **fresh** auth-flow poll (poll → ACCEPTED) now receives
  only `{ status, id, key, serviceInfo? }`. Credentials (`username`,
  `token`, `apiEndpoint`) stay inside the lib.
- Cookie-autologin AUTHORIZED states (page reload after a prior sign-in)
  still carry `apiEndpoint`/`username` so existing pages that build a
  Connection on autologin keep working — autologin happens before any
  fresh `key` exists.

### Added
- `pryv.connectFromKey(key, serviceInfoUrl, serviceCustomizations?)` —
  module-level helper that builds a `Service`, fetches its info, and
  resolves a completed-auth `key` into a `Connection`.
- `Service#connectFromKey(key)` — instance variant for callers that
  already hold a `Service`.
- `examples/cli-login.js` — headless polling pattern reference (Node).
  Pairs with the auth UI's new `?cli=1` query flag, which renders a
  terminal "you can close this window" screen instead of trying to
  close a popup or redirect.

### Migration

For consumers that today do `new pryv.Connection(state.apiEndpoint)` on
the fresh auth-flow path:

Before:
```js
onStateChange: (state) => {
  if (state.id === pryv.Auth.AuthStates.AUTHORIZED) {
    const connection = new pryv.Connection(state.apiEndpoint);
  }
}
```

After:
```js
onStateChange: async (state) => {
  if (state.id === pryv.Auth.AuthStates.AUTHORIZED) {
    const connection = state.key
      ? await pryv.connectFromKey(state.key, serviceInfoUrl)
      : new pryv.Connection(state.apiEndpoint); // cookie-autologin path
  }
}
```

### Added
- `pryv.connectFromKey(key, serviceInfoUrl, serviceCustomizations?)` —
  module-level convenience that builds a `Service`, fetches its info,
  and resolves a completed-auth `key` into a `Connection`.
- `Service#connectFromKey(key)` — instance variant for callers that
  already hold a `Service`.
- `examples/cli-login.js` — headless polling pattern reference (Node).
  Pairs with the auth UI's new `?cli=1` query flag, which renders a
  terminal "you can close this window" screen instead of trying to
  close a popup or redirect.

### Migration
Before (`3.x`):
```js
const authSettings = {
  onStateChange: (state) => {
    if (state.id === pryv.Auth.AuthStates.AUTHORIZED) {
      const connection = new pryv.Connection(state.apiEndpoint);
    }
  },
  ...
};
```

After (`4.0`):
```js
const authSettings = {
  onStateChange: async (state) => {
    if (state.id === pryv.Auth.AuthStates.AUTHORIZED) {
      const connection = await pryv.connectFromKey(state.key, serviceInfoUrl);
    }
  },
  ...
};
```

## [3.4.1]

Lockstep patch of `pryv@3.4.1` + `@pryv/monitor@3.4.1` +
`@pryv/socket.io@3.4.1` + `@pryv/cmc@1.1.1`. Bugfix release; carries
the SDK side of a coordinated fix with the server-side `cmc` plugin
on `open-pryv.io` master.

### `@pryv/cmc@1.1.1`

#### Fixed
- **Features-negotiation contract drift on `acceptInvite` /
  `listAcceptedRelationships`.** Reported by a deploy-side implementer
  against `@pryv/cmc@1.1.0` + `open-pryv.io@04bb2c1`.
  - `acceptInvite` now persists the resolved offer features into
    `content.features` of the `consent/accept-cmc` trigger (both keys
    default to `true` when omitted by the offer, per the README contract;
    explicit `false` is binding both ways). The server-side plugin
    forwards them onto the data-grant access's `clientData.cmc.features`.
    Previously the SDK computed `offerFeatures` but never persisted it,
    so the data-grant access ended up with `clientData.cmc.features:
    null` on the accepter side even when the offer specified default-true.
  - `listAcceptedRelationships` mapper now defaults absent
    `content.features` to `{ chat: true, systemMessaging: true }` (was
    `{ chat: false, system: false }` — both wrong-default AND wrong-key
    name; `systemMessaging` is the documented contract everywhere else).
    The legacy `content.extra` fallback was removed (it was a
    workaround for the SDK-side write bug and is unreachable for
    events produced by `@pryv/cmc >= 1.1.1`).
  - **4 new contract tests** under `[CMCL1OF] J6 features-negotiation`
    pin each fix at unit-test time so a regression surfaces without
    needing a real backend round-trip.

#### Migration
- **No SDK API changes.** Callers of `acceptInvite(conn, capabilityUrl,
  opts)` and `listAcceptedRelationships(conn)` see the same return
  shapes; the fix is in what gets persisted server-side + what the
  mapper exposes when `content.features` is absent.
- **Server compatibility:** the fix is coordinated with the server-side
  `cmc` plugin shipped in `open-pryv.io` master (Plan 68 4th reopen,
  2026-05-21). Older `@pryv/cmc` clients writing to a fixed server will
  still produce `clientData.cmc.features: null` because the SDK isn't
  writing `content.features` — bump to `@pryv/cmc@1.1.1` to get the
  full negotiation persisted.

## [3.4.0]

Lockstep release of `pryv@3.4.0` + `@pryv/monitor@3.4.0` +
`@pryv/socket.io@3.4.0`, plus `@pryv/cmc@1.1.0` (additive — new error
ids on the catalogue + new wire-shape contract tests).

### `@pryv/cmc@1.1.0`

#### Added
- **7 new error ids** on `cmc.errorIds`, mirroring the server-side
  `CmcErrorIds` additions shipped in `open-pryv.io` 2.0.0-pre.4 (cmc
  plugin commit `0306c7e`):
  - `CAPABILITY_TTL_OUT_OF_RANGE` (`cmc-capability-ttl-out-of-range`)
    — server now bounds `content.expiresAt` to `[60s, 30d]` at mint.
    Omit `expiresAt` to use the 7-day default; pick a value in range
    to override.
  - `HANDLER_MISSING_CAPABILITY_ID` (`cmc-handler-missing-capability-id`)
    — was on the server catalog but missing from the SDK mirror.
  - `CHAT_DISABLED` (`cmc-chat-disabled`) — feature-gating: writes
    rejected when the relationship's `clientData.cmc.features.chat ===
    false`. Default-permit on omission.
  - `SYSTEM_MESSAGING_DISABLED` (`cmc-system-messaging-disabled`) —
    same for `features.systemMessaging`. Scope-request /
    scope-update remain protocol-level and permitted regardless.
  - `CLIENTDATA_CMC_FORBIDDEN` (`cmc-clientdata-cmc-forbidden`) —
    `accesses.create` / `accesses.update` reject any user-supplied
    `clientData.cmc.*`. Use this to catch hand-crafted forge attempts
    surfacing as 400-not-200 from the api-server.
  - `RESERVED_STREAM_UNDELETABLE` (`cmc-reserved-stream-undeletable`)
    — `streams.delete` rejects the five reserved CMC parents +
    `:_cmc:_internal:*` + plugin-managed `chats`/`collectors` segments
    even from personal tokens. App code should not target these.
  - `COUNTERPARTY_IDENTITY_MISSING` (`cmc-counterparty-identity-missing`)
    — peer-side `content.from` stamping hook rejects a write when the
    counterparty access has no stored `{username,host}` identity.
    Surfaced for ops; app developers shouldn't see it under normal
    flow.

#### Tests
- New `[CMCXEC]` J9 catalogue-match test pinning all 7 ids against
  the server-side strings. Future drift between SDK + server will
  fail at unit-test time.
- New `[CMCL1OB]`–`[CMCL1OH]` wire-shape contract tests (J3, J4, J5,
  J7, J8) covering `listInvites` (uses `streams` not `streamIds`),
  `listAcceptedRelationships` counterparty-mapping precedence
  (content.from > content.acceptedBy > null fallback), `waitForAccept`
  `sinceTime` filter (defensive passthrough when `ev.time` missing),
  `acceptInvite` `scopeStreamId` requirement, `acceptInvite`
  `dataGrantAccessId` resolution post-completion.

#### Compatibility
- **No source-level breaking changes.** Existing apps using
  `pryv@3.3.x` + `@pryv/cmc@1.0.x` continue to work; the new error ids
  are additive. The `^3.3.0` peer-dep selector on `@pryv/cmc` resolves
  cleanly against `pryv@3.4.0` so apps that pin only `@pryv/cmc` get
  the new `pryv` transitively without action.

### `pryv@3.4.0`, `@pryv/monitor@3.4.0`, `@pryv/socket.io@3.4.0`

- No code changes. Versions bumped in lockstep with `@pryv/cmc@1.1.0`
  so operators upgrade with `npm install pryv@3.4.0 @pryv/cmc@1.1.0`
  and pick up the new ids + the monitor / socket.io packages follow
  via transitive resolution.

### Server-side coverage

This SDK release pairs with `open-pryv.io` 2.0.0-pre.4 (cmc plugin
commit `0306c7e`+) which ships:
- Plugin field-stamping completion (`inviteEventId` on inbox mirrors,
  `requestEventId` on capability accesses via post-create hook).
- Capability TTL configurable per-invite, bounded `[60s, 30d]`.
- Feature-gating enforced at send time on `handleChat` / `handleSystem`.
- Forge-prevention on `accesses.create` / `accesses.update` /
  `streams.delete` (new route-level hooks).
- `content.from` stamping extended from `:_cmc:inbox` to per-app
  chats/collectors writes by counterparty-marked accesses.
- `:_cmc:_internal:*` defense-in-depth filter on `events.get` /
  `events.getOne` / `streams.get`.

See `open-pryv.io/components/cmc/CHANGELOG-v2.md` for the server-side
detail.

## [3.3.2]

Lockstep patch release of `pryv@3.3.2` + `@pryv/monitor@3.3.2` +
`@pryv/socket.io@3.3.2` + `@pryv/cmc@1.0.2`.

### `@pryv/cmc@1.0.2`

#### Fixed
- `readOffer(capabilityUrl)` no longer passes a `streams` filter to
  `events.get`. Follow-up to 1.0.1: the previous fix changed
  `streamIds` to `streams` (correct field name) but the value
  `[':_cmc:_internal:offer']` referenced a stream that doesn't
  exist on the user's account. Only the per-capability children
  `:_cmc:_internal:offer:<capId>` are auto-provisioned, and the
  accepter doesn't know `<capId>` from the `capabilityUrl` alone. The
  api-server rejected the call with `unknown-referenced-resource`.
  The fix mirrors the plugin's own `readOfferViaCapability`
  (`open-pryv.io/components/cmc/src/acceptOrchestration.ts`):
  omit the `streams` filter entirely and rely on the capability
  access's permissions to narrow the response to the single offer
  event the token can read. The `types: ['consent/request-cmc']`
  filter is kept as defense in case the offer stream ever holds more
  than one event in future revisions.

#### Test
- `[CMCL1OA]` updated to assert `events.get` is called WITHOUT a
  `streams` field AND with a `types: ['consent/request-cmc']` filter.

### `pryv@3.3.2`, `@pryv/monitor@3.3.2`, `@pryv/socket.io@3.3.2`

- No code changes. Versions bumped in lockstep with `@pryv/cmc@1.0.2`.

## [3.3.1]

Lockstep patch release of `pryv@3.3.1` + `@pryv/monitor@3.3.1` +
`@pryv/socket.io@3.3.1` + `@pryv/cmc@1.0.1`.

### `@pryv/cmc@1.0.1`

#### Fixed
- `readOffer(capabilityUrl)` now passes `streams` (the recursive read
  filter) to `events.get` instead of `streamIds` (which is the
  `events.create` write target). The api-server schema rejects
  `streamIds` on `events.get` with `OBJECT_ADDITIONAL_PROPERTIES`, so
  the previous code threw on every call. Affects any patient/doctor app
  using `cmc.readOffer(url)` to preview an offer before
  `acceptInvite` — typically apps rendering an offer-preview screen
  with title / description / requested permissions.
- Internal use by `cmc.acceptInvite` was unaffected (its `readOffer`
  call is wrapped in `try/catch` that silently falls back to null
  counterparty fields).

#### Added
- Contract test for `readOffer`'s wire-shape: stubs `pryv.Connection`
  and asserts the inner `apiOne('events.get', …)` call uses `streams`
  (not `streamIds`). This class of typo will now fail at unit-test
  time instead of only against a real api-server.

### `pryv@3.3.1`, `@pryv/monitor@3.3.1`, `@pryv/socket.io@3.3.1`

- No code changes. Versions bumped in lockstep with `@pryv/cmc@1.0.1`
  so the four packages stay aligned (operators upgrade by `npm install
  pryv@3.3.1 @pryv/cmc@1.0.1`; the monitor / socket.io packages follow
  via transitive resolution).

## [3.3.0]

Lockstep release of `pryv@3.3.0` + `@pryv/monitor@3.3.0` +
`@pryv/socket.io@3.3.0`, plus the new sibling package
`@pryv/cmc@1.0.0`.

### `pryv@3.3.0`

#### Removed
- `pryv.cmc.*` namespace (slug helpers, stream-id builders, event-type
  constants, classifiers, `extractActor`). Moved to the new sibling
  package `@pryv/cmc@1.0.0`. The single consumer of `pryv.cmc.*`
  (hds-macro) was still on `pryv@3.0.4` at the time of this release;
  no migration shim was added. Apps using `pryv.cmc.*` from a
  hypothetical `npm install pryv@3.2.0` should `npm install @pryv/cmc`
  and replace `pryv.cmc.X` with `cmc.X` via
  `const cmc = require('@pryv/cmc')`.

#### Added
- `pryv.utils.decomposeAPIEndpoint(apiEndpoint, serviceInfoApi)` —
  decomposes a Pryv apiEndpoint into `{ token, username, host }` by
  inverting the platform's `service.info.api` URL template (subdomain
  vs path-style). Returns the **canonical platform host** (no
  `<username>.` subdomain prefix) — the identity cross-account
  features (e.g. CMC counterparty slugs) key on, regardless of which
  user the endpoint belongs to. Previously available as
  `pryv.cmc.extractActor` (now in `@pryv/cmc`); promoted to `utils`
  since it's generally useful for any caller mixing subdomain and
  path-style topologies. Return shape typed as
  `pryv.DecomposedAPIEndpoint`.

### `@pryv/cmc@1.0.0` (NEW)

New sibling package — see `components/pryv-cmc/README.md` (and the
inline JSDoc) for the full Level-0 + Level-1 surface.

- **Level-0** — moved verbatim from `pryv.cmc.*`: namespace + event-type
  constants, slug helpers (`slugifyHost` / `counterpartySlug` /
  `parseCounterpartySlug`), stream-id builders, classifiers, parsers,
  and the typed `errorIds` catalogue + new `CmcError` class.
- **Level-1** — protocol functions on top of `pryv.Connection`:
  `createInvite`, `listInvites`, `getInviteStatus`, `revokeRelationship`,
  `invalidateCapability`, `requestScopeUpdate`, `readOffer`,
  `acceptInvite` (default-waits for trigger `status: 'completed'`, opt
  out with `waitForCompletion: false`), `refuseInvite`,
  `revokeAcceptance`, `listAcceptedRelationships`, `sendChat`,
  `sendSystemAlert`, `sendSystemAck`, `acceptScopeUpdate`,
  `refuseScopeUpdate`.
- **Observation scopes** — `scopes.inbox()`, `scopes.chats(...)`,
  `scopes.collectors(...)` return `{ streams: [...] }` objects ready to
  hand to `new pryv.Monitor(conn, scope)`.
- Peer-depends on `pryv@^3.3.0`. Targets Node ≥ 20.

### `@pryv/monitor@3.3.0`, `@pryv/socket.io@3.3.0`

- No code changes. Versions bumped in lockstep with `pryv@3.3.0` so the
  three companion packages stay aligned on a single release line.

## [3.1.0]

Plan 66 (open-pryv.io ≥ 2.0.0-pre.X): access versioning.

### Added
- `pryv.utils.parseAccessRef(ref) → { base, serial | null }` — parses the wire-format access reference. Bare cuid → `{ base, serial: null }`, composite `<base>:<serial>` → `{ base, serial: <int> }`. Throws on malformed input.
- `pryv.utils.serializeAccessRef({ base, serial }) → string` — inverse helper.
- `pryv.StaleAccessIdError` — typed error (extends `PryvError`) surfaced when the server responds with `409 stale-resource` on `accesses.update` / `accesses.delete`. Carries `{ provided, currentSerial }` in `.data` so callers can refetch + retry.
- `connection.updateAccess(id, changes)` — convenience wrapper around `accesses.update`. Automatically translates the server's 409 response into `StaleAccessIdError`.
- `connection.getAccessWithHistory(id)` — convenience wrapper around `accesses.getOne?includeHistory=true`. Returns `{ access, current?, history?: [...] }`.
- `connection.accessInfo(forceRefresh)` — now memoized. First call fetches from the server and caches; subsequent calls return the cached copy in O(1). Pass `forceRefresh: true` to bypass the cache and re-fetch. Cached object reference is stable across calls (safe to compare).
- `connection.socket.open()` — when the server emits `accessUpdated` (Plan 66 fine-grained event), the SocketIO layer automatically invokes `connection.accessInfo(true)` so the cache reflects the new permissions / serial on the next read. Best-effort: a failed refresh leaves any prior cached value intact.
- `@pryv/socket.io`: `'accessUpdated'` is now an allowed event for `socket.on(...)`. Payload: `{ type: 'access-updated', accessId: '<base>:<serial>', serial }`.
- `@pryv/monitor`: `monitor.onAccessUpdated(handler)` — register a callback for the server-pushed `accessUpdated` event. Requires `Monitor.UpdateMethod.Socket` (the event is server-pushed via socket.io; polling-based update methods won't fire it). The handler receives the structured payload above.

### Notes
- Wire-format compatibility: every `access.id` / `access.createdBy` / `access.modifiedBy` returned by a Plan-66-capable server is parseable with `parseAccessRef`. Older servers still return bare cuids — `parseAccessRef` returns `{ base, serial: null }` for those, so callers can use the helper unconditionally.

## [3.0.4](https://github.com/pryv/lib-js/compare/3.0.3...3.0.4)

### Added
- `Service.userExists(userId)` — `true`/`false` lookup, no throw on 404.
- `Service.userIdForEmail(email)` — returns username or `null`.
- `Service.availableHostings()` — raw `<register>/hostings` tree.
- `Service.flatHostings()` — list of `{ key, name, description, region, zone, availableCore, available }` items.
- `Service.createUser(opts)` — register a new user; hides v1/v2 endpoint shape difference. Pass `hosting: 'auto'` to pick the first available hosting.
- `Service.requestPasswordReset(userId, appId)` — pre-auth reset trigger.
- `Service.resetPassword(userId, newPassword, resetToken, appId)` — pre-auth password set with token.
- `Service.mfaChallenge(userId, mfaToken)` — re-trigger an MFA SMS challenge during a pending login.
- `Service.mfaVerify(userId, mfaToken, code)` — finish an MFA-protected login; returns a `Connection`.
- `Service.startAccessRequest(authRequest)` — POST the platform auth endpoint, returns `{ key, authUrl, poll, pollRateMs }`. Use for non-browser auth flows; `Browser.setupAuth` already wraps this for the browser case.
- `Service.pollAccessRequest(keyOrPollUrl)` — one-shot poll; accepts the canonical poll URL or a bare key.
- `pryv.MfaRequiredError` — thrown by `Service.login` when the platform returns `{ mfaToken }` instead of `{ token }`. Extends `PryvError`, carries `.mfaToken`. Replaces the previous `Error('Invalid login response: …')` substring-matching path with a typed branch.
- `PryvError.fromApiResponse(response, body)` static factory; `PryvError` instances now carry `id`, `status`, `response` fields when built via the factory (additive — legacy 2-arg `new PryvError(message, innerObject)` constructor unchanged).
- `pryv.ERRORS` — frozen catalogue of API error ids (mirrors `open-pryv.io/components/errors/src/ErrorIds.js`). Use these constants instead of hardcoding magic strings.

### Changed
- `Service.login` now throws `PryvError` (with structured `id`/`status`/`response`) on non-2xx responses instead of plain `Error`. The `error.message` still matches the API's `body.error.message` so existing substring-matching consumer code keeps working — but consumers can now branch on `err.id` / `err.status` instead.

## [3.0.3](https://github.com/pryv/lib-js/compare/3.0.2...3.0.3)
- `@pryv/socket.io`: cap reconnection (`reconnectionAttempts: 10`, `reconnectionDelayMax: 60000`, `randomizationFactor: 0.5`) so a server-side outage no longer drives an unbounded reconnect loop. Listens for `reconnect_failed` and surfaces a terminal `error` event so consumers can clean up instead of leaving a zombie socket reference.
- `@pryv/monitor`: when the underlying socket.io transport dies (terminal `reconnect_failed`), drop the cached socket reference so a future `Changes.READY` cycle rebuilds from scratch instead of short-circuiting on the dead handle.

## [3.0.2](https://github.com/pryv/lib-js/compare/3.0.0...3.0.2)
- Socket.IO: use WebSocket transport directly instead of polling-first. Fixes connection failures against service-core v2 cluster mode (which disables HTTP long-polling).

## [3.0.0](https://github.com/pryv/lib-js/compare/2.4.5...3.0.0)
- Removing superagent dependency (breaking change)
- Enhancing test suite
- Changing linter & typescript coverage

## [2.4.5](https://github.com/pryv/lib-js/compare/2.3.1...2.4.5)
- Enhanced typescripts definition
- Adding `Connextion.apiOne()` and `Connextion.apiOne()`
- Some untracked changes

## [2.3.1](https://github.com/pryv/lib-js/compare/2.2.0...2.3.1)

### Deprecated
- `global.Pryv`, renamed to `global.pryv` (when loaded with `<script>`)
- `utils.extractTokenAndApiEndpoint()`, renamed to `utils.extractTokenAndAPIEndpoint()`
- `utils.buildPryvApiEndpoint()`, renamed to `utils.buildAPIEndpoint()`

### Changed
- _Dev: Grouped library and add-ons (Socket.IO & Monitor) in monorepo_
- _Dev: run tasks with `just`, lint with `semistandard`, license with `source-licenser`_

### Removed
- JSDoc generated docs (to avoid confusion with docs in READMEs)


## [2.2.0](https://github.com/pryv/lib-js/compare/2.1.7...2.2.0) – 2022-01-10

### Added
- TypeScript typings from [@ovesco](https://github.com/ovesco)


## [2.1.7](https://github.com/pryv/lib-js/compare/2.1.0...2.1.7) – 2021-05-10

### Removed
- _Dev: Removed `jsdoc` dependency for security reason_


## [2.1.0](https://github.com/pryv/lib-js/compare/2.0.3...2.1.0) – 2020-10-22

### Added
- Extendable UI feature

### Changed
- UI separated from the Authentication logic


## [2.0.3](https://github.com/pryv/lib-js/compare/2.0.1...2.0.3) – 2020-06-22

### Added
- `Connection.username()`

### Fixed
- `Origin` header in browser distribution

### Security
- Various dependencies upgrades


## 2.0.1 Initial release – 2020-04-06
