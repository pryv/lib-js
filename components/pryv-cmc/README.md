# CMC client helpers for `pryv`

Cross-account Messaging & Consent (CMC) client-side helpers for the [Pryv JavaScript library](https://github.com/pryv/lib-js). CMC enables federated consent + chat + system notifications across two Pryv accounts (same or different platforms) via the open-pryv.io `cmc` plugin.


## Usage

`@pryv/cmc` is a **sibling package** to `pryv` — imported separately, not attached to the `pryv` namespace. It uses the standard `pryv.Connection` to talk to the server.


### Importing

#### NPM

`npm install --save pryv @pryv/cmc`, then in your code:

```js
const pryv = require('pryv');
const cmc = require('@pryv/cmc');
```

`@pryv/cmc` requires `pryv@^3.3.0` as a peer dependency.

#### `<script>` tag

`pryv-cmc.js` must be loaded **after** `pryv.js`. The package exposes its API on the global `pryvCmc`:

```html
<script src="https://api.pryv.com/lib-js/pryv.js"></script>
<script src="https://api.pryv.com/lib-js/pryv-cmc.js"></script>
<script>
  const cmc = window.pryvCmc;
</script>
```


### Surface

`@pryv/cmc` ships two layers:

- **Level 0** — pure helpers (constants, slug + stream-id builders, classifiers, `errorIds`). Used to construct or parse identifiers without a network call.
- **Level 1** — protocol functions taking a `pryv.Connection` and a parameters object. Each maps to one server-side CMC operation.


### Level 0 — constants + helpers

#### Namespace constants

- `cmc.NS` = `:_cmc:` — reserved root for the CMC stream tree.
- `cmc.NS_INBOX` = `:_cmc:inbox` — one-shot lifecycle stream (delivered events from peers).
- `cmc.NS_APPS` = `:_cmc:apps` — per-app scope root.
- `cmc.NS_INTERNAL` = `:_cmc:_internal` — plugin-private root.
- `cmc.NS_INTERNAL_RETRIES` = `:_cmc:_internal:retries` — retry queue stream.

#### Event types

`cmc.ET_REQUEST` (`consent/request-cmc`), `cmc.ET_ACCEPT` (`consent/accept-cmc`), `cmc.ET_REFUSE` (`consent/refuse-cmc`), `cmc.ET_REVOKE` (`consent/revoke-cmc`), `cmc.ET_INVALIDATE_LINK` (`consent/invalidate-link-cmc`), `cmc.ET_SCOPE_REQUEST` (`consent/scope-request-cmc`), `cmc.ET_SCOPE_UPDATE` (`consent/scope-update-cmc`), `cmc.ET_CHAT` (`message/chat-cmc`), `cmc.ET_SYSTEM_ALERT` (`notification/alert-cmc`), `cmc.ET_SYSTEM_ACK` (`notification/ack-cmc`), `cmc.ET_MEMBER_ACCESS` (`consent/member-access-cmc`), `cmc.ET_MEMBER_REVOKE` (`consent/member-revoke-cmc`, written by the server only), `cmc.ET_RELATIONSHIP` (`consent/relationship-cmc`, written by the server only, see `listRelationships`).

Grouped collections: `cmc.EVENT_TYPES_LIFECYCLE`, `cmc.EVENT_TYPES_CHAT`, `cmc.EVENT_TYPES_SYSTEM`.

#### Slug + stream-id builders

```js
cmc.slugifyHost('pryv.me');                                     // → 'pryv-me'
cmc.counterpartySlug({ username: 'alice', host: 'pryv.me' });   // → 'alice--pryv-me'
cmc.counterpartySlug({ username: 'ab--cd', host: 'pryv.me' });  // → 'ab---cd--pryv-me'
cmc.parseCounterpartySlug('alice--pryv-me');                    // → { username: 'alice', hostSlug: 'pryv-me' }

cmc.appScope('my-app');                                         // → ':_cmc:apps:my-app'
cmc.chatStreamUnder(':_cmc:apps:my-app', 'alice--pryv-me');     // → ':_cmc:apps:my-app:chats:alice--pryv-me'
cmc.collectorStreamUnder(':_cmc:apps:my-app', 'alice--pryv-me');// → ':_cmc:apps:my-app:collectors:alice--pryv-me'
```

`cmc.SEPARATOR` is `--`. A name may hold `--` too (a user name `ab--cd`, a punycode host `xn--...`): there a run of two or more hyphens is written with one more, so the separator is the only run of exactly two. Never split a slug on `--` yourself: use `cmc.parseCounterpartySlug`, which returns the names unescaped.

#### Classifiers + parsers

```js
cmc.isCmcStreamId(':_cmc:apps:my-app');                  // → true
cmc.isAppNestedPluginStream(':_cmc:apps:my-app:chats:s'); // → true
cmc.isReservedAccessName('cmc:my-app:alice@pryv.me');     // → true: the server refuses it as a name you give
cmc.getAppCode(':_cmc:apps:my-app:study-1');              // → 'my-app'
cmc.parseChatStreamId(':_cmc:apps:my-app:chats:a--p-me'); // → { appCode, scopeStreamId, counterpartySlug, counterparty }
cmc.parseCollectorStreamId(...);                          // → { ... } same shape
```

#### Error id catalogue

`cmc.errorIds` mirrors the server-side `CmcErrorIds` catalogue (see the table and the 3.21.0 addendum below). Match on these constants when observing `trigger.content.failure.reason` or `error.data.id` from a failed `events.create` / `accesses.create` instead of parsing English `error.message`.

Lifecycle / handler / chat-routing examples: `cmc.errorIds.CAPABILITY_INVALID` (`'cmc-capability-invalid'`), `cmc.errorIds.CAPABILITY_CONSUMED`, `cmc.errorIds.CAPABILITY_INVALIDATED`, `cmc.errorIds.CAPABILITY_ALREADY_ACCEPTED_BY_YOU`, `cmc.errorIds.HANDLER_DELIVERY_FAILED`, `cmc.errorIds.CHAT_NO_REMOTE_APIENDPOINT`, etc.

**Added in `@pryv/cmc@1.1.0`** (server-side `open-pryv.io` ≥ 2.0.0-pre.4):

| Const | String | When you'll see it |
|---|---|---|
| `CAPABILITY_TTL_OUT_OF_RANGE` | `'cmc-capability-ttl-out-of-range'` | `createInvite({ expiresAt })` resolves outside the bounds for the mode: `[60s, 30d]` single-use; at least 60s, no upper bound, open-link. Omit `expiresAt` to use the 7-day default. |
| `CAPABILITY_NO_EXPIRY_NOT_ALLOWED` | `'cmc-capability-no-expiry-not-allowed'` | `createInvite({ expiresAt: null })` without `mode: 'open-link'`. Thrown client-side before anything is written; the server refuses it too. |
| `HANDLER_MISSING_CAPABILITY_ID` | `'cmc-handler-missing-capability-id'` | Plugin handler couldn't find `content.capabilityId` on the trigger event. |
| `CHAT_DISABLED` | `'cmc-chat-disabled'` | `sendChat` against a relationship whose negotiated `features.chat: false` and which still has a chat stream (accepted before open-pryv.io 2.0.0-rc.38; later ones have no chat stream, see Features negotiation). Default-permit on omission. |
| `SYSTEM_MESSAGING_DISABLED` | `'cmc-system-messaging-disabled'` | `sendSystemAlert` / ack against `features.systemMessaging: false`. Scope-request / scope-update remain permitted regardless. |
| `SELF_ACCEPT_FORBIDDEN` | `'cmc-self-accept-forbidden'` | `acceptInvite` with the account that made the offer (an open link opened while signed in as the requester). Refused by open-pryv.io 2.0.0-rc.38 and later before anything is provisioned. |
| `CLIENTDATA_CMC_FORBIDDEN` | `'cmc-clientdata-cmc-forbidden'` | `accesses.create` / `accesses.update` rejected user-supplied `clientData.cmc.*` (the namespace is plugin-owned). |
| `RESERVED_ACCESS_NAME` | `'cmc-reserved-access-name'` | 400 `invalid-operation`: an access name of the shapes the server gives a relationship's accesses (any `cmc-back-channel-...`, any `cmc:<x>:<y>@<z>` / `cmc-member:<x>:<y>@<z>`; test with `cmc.isReservedAccessName`), on `accesses.create`, an `accesses.update` changing the name, an accept's `accessName` and an access request's `cmcInvites[].accessName`, for every token, whether such an access exists or not. Choose another name. `acceptInvite`, `acceptMembership` and `requestAcceptUrl` throw it before anything is written. Server-side, open-pryv.io 2.0.0-rc.115 (an older core takes such a name). |
| `RESERVED_STREAM_UNDELETABLE` | `'cmc-reserved-stream-undeletable'` | `streams.delete` rejected on a plugin-managed `:_cmc:*` parent (incl. personal-token deletes). |
| `COUNTERPARTY_IDENTITY_MISSING` | `'cmc-counterparty-identity-missing'` | Peer-side `content.from` stamping hook rejected — the counterparty access lacks `{username,host}` (ops-level, shouldn't happen under normal flow). |

**Added in `@pryv/cmc@3.21.0`** for [group membership](#group-accounts-membership): refused when the trigger is written (`error.data.id`) `MEMBER_ACCESS_NOT_MEMBER`, `MEMBER_ACCESS_RELATIONSHIP_NOT_FOUND`, `MEMBER_ACCESS_SCOPE_OUTSIDE_MEMBERSHIP`, `MEMBER_ACCESS_PERMISSIONS_NOT_SUBSET`, `MEMBER_ACCESS_EXPIRY_OUT_OF_RANGE`, `MEMBER_ACCESS_RATE_LIMITED`, `MEMBER_ACCESS_IN_FLIGHT`, `MEMBERSHIP_PERMISSIONS_INVALID`, `MEMBER_STAMP_INVALID`; recorded on the trigger (`failure.reason`) `MEMBER_ACCESS_GRANT_NOT_DELEGABLE`, `MEMBER_ACCESS_PEER_REJECTED`, `MEMBER_ACCESS_PEER_UNREACHABLE`, `MEMBER_ACCESS_MEMBERSHIP_GONE`, `MEMBER_ACCESS_NOT_RETRYABLE`, `MEMBER_REVOKE_RESIDUAL`, `MEMBER_CHANNEL_NOT_SUPPORTED`. Three are produced by this package only, never by a server: `MEMBER_ACCESS_UNSUPPORTED` (`'cmc-member-access-unsupported'`, the group's core answered without an access), `MEMBER_ACCESS_TOKEN_MISSING` (`'cmc-member-access-token-missing'`, the access was created but the answer arrived without its token) and `MEMBERSHIP_OFFER_EXPECTED` (`'cmc-membership-offer-expected'`, `acceptMembership` given an ordinary offer). Also added: `OFFER_STREAM_NOT_OFFERABLE` (`'cmc-offer-stream-not-offerable'`, on the accept trigger: an offer asks a stream the server manages on the accepter's account: the inbox, the internal subtree, a chats / collectors leaf, the `:_cmc:apps` root; refused at write too, as `cmc-invalid-event-content`; not the same id as `OFFER_INVALID_PERMISSIONS`) and `INVALIDATE_LINK_SCOPE_MISMATCH` (`'cmc-invalidate-link-scope-mismatch'`, `consent/invalidate-link-cmc` written on a stream that does not hold the invite it names).

**Added in `@pryv/cmc@3.25.0`** (server-side open-pryv.io 2.0.0-rc.90 and later, both permanent, never retried): `ACCEPT_WITHDRAWN` (`'cmc-accept-withdrawn'`, on the accepter's accept trigger: a queued retry of an accept whose consent ended meanwhile, its accept carrying `withdrawal` or deleted, or that a newer accept for the same counterparty and scope replaced; nothing is minted or delivered again) and `INCOMING_ACCEPT_SUPERSEDED` (`'cmc-incoming-accept-superseded'`, on the requester's core: an accept received before the one the relationship is paired with, refused when retried). Also, in `@pryv/cmc@3.26.0`, `MEMBER_CHAT_RATE_LIMITED` (`'cmc-member-chat-rate-limited'`, HTTP 429 with a `Retry-After` header: a group member's chat replies past the core's per-membership budget, see [Replying to a patient](#group-accounts-membership)).

**Counterparty identity and authorship** (server-side, open-pryv.io 2.0.0-rc.99): a core takes a counterparty's `user@host` only on the endpoint that host's platform gives that user, and checks the granted access before recording a relationship. On the accept trigger (`failure.reason`) or on the requester's core when an accept arrives: `COUNTERPARTY_UNVERIFIED` (`'cmc-counterparty-unverified'`, the claimed identity is not the endpoint's; `failure.detail = { claimed, endpoint, cause }`; permanent), `COUNTERPARTY_VERIFICATION_UNAVAILABLE` (`'cmc-counterparty-verification-unavailable'`, the named host's service information could not be read; retried, or accept again later), `CAPABILITY_OFFER_NOT_MINTED` (`'cmc-capability-offer-not-minted'`, the event read through the link is not in its own offer stream; permanent), `INCOMING_ACCEPT_GRANT_MISMATCH` (`'cmc-incoming-accept-grant-mismatch'`, requester side: the granted access was not minted for this account; permanent) and `INCOMING_ACCEPT_GRANT_UNREADABLE` (`'cmc-incoming-accept-grant-unreadable'`, the same check could not be made; retried); `BACK_CHANNEL_ENDPOINT_MISMATCH` (`'cmc-back-channel-endpoint-mismatch'`, accepter side: a back-channel on another endpoint than the verified one; permanent). API errors (`error.data.id`): `MINT_IDENTITY_UNAVAILABLE` (`'cmc-mint-identity-unavailable'`, writing an invite with a capability when the core cannot read its own account's identity; write it again), `PROTECTED_STREAM_GRANT` (`'cmc-protected-stream-grant'`, 403: an app or shared access gave a permission under `:_cmc:_internal`) and `COUNTERPARTY_NOT_AUTHOR` (`'cmc-counterparty-not-author'`, 403: a counterparty access, the peer's token on your account, changed a chat or system message it did not create). On the accept trigger, `COUNTERPARTY_IDENTITY_CONFLICT` (`'cmc-counterparty-identity-conflict'`, permanent): the account already relates, or related, to another identity whose per-peer stream ids would be the same (for instance `clinic.example.com` and `clinic-example.com`, or the same host on another port); end that relationship and delete its two per-peer streams first.

**Closed platforms** (server-side, open-pryv.io 2.0.0-rc.100): a platform may limit its exchanges to listed platforms. `PEER_HOST_NOT_ALLOWED` (`'cmc-peer-host-not-allowed'`, `failure.detail = { host, stage }`; permanent) is then the failure of an accept, refuse, chat or system trigger toward another one, and the error id of what a counterparty of another one writes (403). Revoking always works.

**Versioned ids**: the API lists an updated access as `<id>:<serial>`. Revoking takes any serial; a scope update takes the current one or the id alone, and fails with `SCOPE_UPDATE_TARGET_STALE` (`'stale-access-id'`, `failure.detail = { accessId, currentSerial }`; permanent) on an earlier one. From open-pryv.io 2.0.0-rc.100 a scope update raises the serial, as `accesses.update` does: `acceptScopeUpdate` returns the new id as `dataGrantAccessRef` (`dataGrantAccessId` stays the id alone). The accesses the collector made through the grant are narrowed with it; when one cannot be, the scope update fails with `SCOPE_UPDATE_NARROWING_INCOMPLETE` (`'cmc-scope-update-narrowing-incomplete'`, `failure.detail = { accessId, accessIds }`), nothing reported as applied, and the server retries it. `revocationMatches` and `listSweeps` compare the access, not its version.

**The rest of the server catalogue** (`@pryv/cmc` 3.29.0): every other id a server records on a trigger or answers as `error.data.id` is listed too, among them `CAPABILITY_ACCESS_NOT_FOUND` (`'cmc-capability-access-not-found'`, permanent: the capability an invalidate-link trigger names, or a refuse delivered through an invite link, is not held by the account; cores up to open-pryv.io 2.0.0-rc.101 recorded `'capability-access-not-found'`), `INVALIDATE_LINK_FAILED` (`'cmc-invalidate-link-failed'`, the link could not be closed, `failure.detail.cause`) and `EVENT_TYPE_NOT_ALLOWED` (`'cmc-event-type-not-allowed'`, 400: a type the inbox does not take, or a `consent/refuse-cmc` written by a relationship access, the peer's token on your account, anywhere else). `CmcErrorId` now holds every value of `errorIds`.

**Where an invite is written** (`@pryv/cmc` 3.29.0): `createInvite` on a `scopeStreamId` outside `:_cmc:apps:*` is taken only from the account's personal token, the invite's app scope then being `:_cmc:apps:<requesterMeta.appId>` (`appCode` by default; both sides anchor the relationship there). A `requesterMeta.appId` that is not an app code (lower-case letters, digits and `-`, at most 100 characters, not `chats` or `collectors`) answers `CAPABILITY_REQUEST_APP_ID_INVALID` (`'cmc-capability-request-app-id-invalid'`, 400); any other token answers `CAPABILITY_REQUEST_APP_SCOPE_REQUIRED` (`'cmc-capability-request-app-scope-required'`, 400). Nothing is stored either way.

**Relationship reach** (`@pryv/cmc` 3.30.0, server-side open-pryv.io 2.0.0-rc.112; see [Relationship reach](#relationship-reach)). Turning it off: `SCOPE_UPDATE_FEATURE_REFUSED` (`'cmc-scope-update-feature-refused'`, 400 at write: a scope update set a feature other than `reach: false`; on the trigger: reach turned off from the requesting side) and `SCOPE_UPDATE_REACH_CHILDREN_LEFT` (`'cmc-scope-update-reach-children-left'`, trigger `failed`: reach is off on the grant but some reach accesses could not be deleted yet, `failure.detail = { accessId, accessIds }`; the server retries it, and `turnReachOff` returns it as a state instead of throwing). On the requesting core's `cmc.reachRoster` / `cmc.reachAccess` (`error.data.id`): `REACH_DISABLED` (400), `REACH_FORBIDDEN` (`'cmc-reach-forbidden'`, 403: the caller has no `relationshipReach: allowed`), `REACH_UNAVAILABLE` (400, one answer with no detail), `REACH_SCOPE_REQUIRED` (400), `REACH_PERMISSIONS_NOT_SUBSET` (400), `REACH_EXPIRY_OUT_OF_RANGE` (400), `REACH_RATE_LIMITED` (`'cmc-reach-rate-limited'`, 429 with `Retry-After`; with `data.reason: 'accepting-core-cap'` and `Retry-After: 60`, from 2.0.0-rc.112, the accepting core already holds as many live reach accesses of this relationship as it allows), `REACH_IN_FLIGHT` (429), `REACH_PEER_UNREACHABLE` (503), `REACH_PEER_REJECTED` (502, `data: { peerErrorId, httpStatus }`). On the accepting core, an access created through a consent grant: `REACH_STAMP_REFUSED` (`'cmc-reach-stamp-refused'`, 403, `data.reason` `'disabled'`, `'reach-off'` or `'too-many'`), `REACH_STAMP_INVALID` (400), `STAMP_REQUIRED` (`'cmc-stamp-required'`, 403) and `REACH_CHILD_UPDATE_REFUSED` (403). Produced by this package only: `REACH_NOT_OFFERED` (`'cmc-reach-not-offered'`, `acceptInvite` asked for reach on an offer that does not carry it; nothing written).

**No existence answer for what the caller cannot read** (server-side, open-pryv.io 2.0.0-rc.115). The ids of a relationship's record (`cmcrl_...`, the `relationshipEventId` of `listRelationships`) and of its channel streams (`<scope>:chats:<counterparty-slug>`, `<scope>:collectors:<counterparty-slug>` and their `chats` / `collectors` parents) can be computed, so an access that cannot read them gets the answer of an absent one: 404 `unknown-resource` on the record (`events.getOne`, `events.update`, `events.delete`, attachments), 400 `unknown-referenced-resource` for such a stream named in `events.get` `streams` or in `streamIds` of `events.create` / `events.update`, 404 `unknown-resource` on `streams.update`. Older cores answered 403 `forbidden`: do not read a 403 there as "exists, not mine". An access that reads them gets the same answers as before. The deletion of a relationship record is listed (`events.get` with `includeDeletions`) and answered by `events.getOne` only to the personal token: an app or shared token that syncs deletions (`@pryv/monitor`, an incremental backup) keeps its copy of a deleted record until it reads the records again (`listRelationships`).

The full list lives in [`src/index.js`](src/index.js) (and the typed mirror in [`src/index.d.ts`](src/index.d.ts)).

`cmc.CmcError` is a typed `Error` subclass carrying `.id` (one of `errorIds.*`) and `.cause` (the server's raw `failure` object, or the API error it wraps). It's thrown by `acceptInvite` on `status: 'failed'` (and before writing anything when the offer read shows the link already consumed or invalidated) and by the membership helpers below.

#### Capability TTL bounds

The server validates `content.request.expiresAt` (Unix seconds) at mint time: a single-use invite must resolve to `[60s, 30d]` from now, an open-link invite to at least 60s with no upper bound. Pass `expiresAt` to `cmc.createInvite()` to override the default 7-day lifetime; omit it for the default. Out-of-bounds values reject with `cmc-capability-ttl-out-of-range` before the capability access is minted (the error data carries `mode` and `maxTtlSeconds`, `null` for open-link).

Open-link invites may pass `expiresAt: null` for a link without expiry (for example a registration link published on a website); the link then works until `cmc.invalidateCapability()` and the result's `expiresAt` is `null`. `null` with `mode: 'single-use'` throws `cmc-capability-no-expiry-not-allowed` client-side.

Against a core that predates these rules: `null` is minted with the 7-day default and the result carries a number, so check `expiresAt === null` when you rely on it; an open-link `expiresAt` beyond 30 days is refused with `cmc-capability-ttl-out-of-range` and `maxTtlSeconds: 2592000`. A core whose event-types catalogue predates 1.1.2 refuses `null` before the CMC plugin sees it, with `invalid-parameters-format` at `#/request/expiresAt`.

#### Features negotiation

`cmc.createInvite({ features: { chat, systemMessaging } })` opts the relationship in or out of each cross-account channel.

- **Both default to `true`** when the key is omitted (matches the offer-side default).
- **The server resolves them from the offer** (open-pryv.io 2.0.0-rc.38 and later): the accept may only narrow them, never turn on a feature the offer turned off. The resolved pair is stamped on the accept event, on both relationship accesses (`clientData.cmc.features`) and on the requester's inbox mirror. Read `features` there, not the existence of a chat stream, to decide whether to offer chat.
- **A relationship without chat has no chat channel**: no `chats:<counterparty-slug>` stream and no chat permission on either side (the `chats` parent stays). `sendChat` on it fails with `unknown-referenced-resource` (the chat stream does not exist), and a counterparty writing a `message/chat-cmc` directly is refused with HTTP 403, `data.id: 'cmc-chat-disabled'`.
- **Relationships accepted before that release** keep their chat stream; on them `sendChat` / `sendSystemAlert` reject with `cmc-chat-disabled` / `cmc-system-messaging-disabled` when the recorded value is `false`, and the server refuses a direct write the same way. A new invite is needed to turn a feature back on.
- `cmc.scopes.{inbox, chats, collectors}` and `cmc.revokeRelationship` are unaffected: those are protocol surfaces, not message channels.
- **`reach` is explicit on both sides** (open-pryv.io 2.0.0-rc.112): `createInvite({ accessType: 'app', features: { reach: true } })` offers it, and it holds only when the accept asks it too (`acceptInvite` `opts.features.reach: true`). Silence on either side is false. See [Relationship reach](#relationship-reach).

#### `pryv.utils.decomposeAPIEndpoint`

The companion `pryv.utils.decomposeAPIEndpoint(apiEndpoint, serviceInfoApi)` returns `{ token, username, host }` with `host` being the **canonical platform host** (no `<username>.` subdomain prefix). It's the right way to derive the `{ username, host }` arguments for `cmc.counterpartySlug`. It lives in `pryv.utils` (not `cmc.*`) because it's generally useful — see the [pryv README](../pryv#readme).


### Level 1 — protocol functions

Each function takes a `pryv.Connection` and a parameters object. All return Promises. The full TypeScript signatures live in [`src/index.d.ts`](src/index.d.ts).

#### Provider side (the requester)

```js
const invite = await cmc.createInvite(conn, {
  appCode: 'my-app',
  scopeStreamId: ':_cmc:apps:my-app:study-1',
  displayName: 'Dr. Alice',
  requestedPermissions: [{ streamId: 'fertility', level: 'read' }],
  mode: 'single-use',            // or 'open-link'
  consent: { en: 'I consent to share data for this study.' },
  features: { chat: true, systemMessaging: true }
  // allowUserChoice: true,      // the accepter may grant a subset (default: all or nothing)
  // accessType: 'app',          // delegable grant: you may create sub-accesses from it
  // requireVerifiedEmail: true, // accepting takes a proved email address, see below
});
// invite = { inviteEventId, capabilityUrl, mode, expiresAt (number | null) }

const arrived = await cmc.waitForAccept(conn, {
  fromUsername: 'bob',           // identify the expected accepter
  appCode: 'my-app',
  timeoutMs: 15000
});
// arrived = { acceptInboxEventId, grantedAccessApiEndpoint, counterparty, features }
// grantedAccessApiEndpoint is the data-grant access on bob's account —
// use it to query bob's data.

const revoked = await cmc.revokeRelationship(conn, {
  inviteEventId: invite.inviteEventId,     // OR pass { accessId, scopeStreamId } directly
  reason: { en: 'study completed' }
});
// revoked = { revokeEventId, status: 'completed' }
// Waits for the server's outcome by default (the core answers the write `pending`
// and revokes afterwards): throws CmcError when it is refused or fails, err.id the
// reason (e.g. 'cmc-revoke-forbidden', 'cmc-revoke-counterparty-access-not-found').
// `waitForCompletion: false` resolves right after the write ({ status: 'pending' });
// `completionTimeoutMs` (default 60000) bounds the wait, then CmcError
// 'cmc-capability-timeout' with err.cause.revokeEventId (the revoke may still complete).
// A revoke of the connection's own access resolves 'completed' when its token stops
// working; a token refused while waiting on any other revoke throws
// 'cmc-revoke-outcome-unknown' (err.cause.revokeEventId): read the outcome again with a
// valid token.

// Withdraw an invite: an open-link invite, or a single-use invite nobody
// accepted yet (open-pryv.io 2.0.0-rc.56 and later; a no-op once accepted).
// The offer text stays readable through the link until it expires, so give
// invites you may withdraw a short expiresAt.
await cmc.invalidateCapability(conn, {
  inviteEventId: invite.inviteEventId,
  reason: { en: 'study cohort closed' }
});

const list = await cmc.listInvites(conn, { appCode: 'my-app', limit: 1000 });
// list = { items: InviteRecord[], truncated: boolean }

const one = await cmc.getInviteStatus(conn, invite.inviteEventId);
// one.status: 'pending' | 'delivered' (open), 'accepted' / 'refused' / 'revoked'
// (single-use, with one.counterparty and one.backChannelAccessId once accepted),
// 'invalidated' (withdrawn: open-link, or single-use not accepted, from
// open-pryv.io 2.0.0-rc.56), or 'expired' (derived). A refused single-use invite
// may still be accepted later.

const joined = await cmc.listInviteAccepters(conn, { inviteEventId: invite.inviteEventId });
// joined = { items: [{ username, host, acceptedAt, backChannelAccessId, scopeStreamId }] }
// Who is currently joined (both modes); a revoked relationship drops out.

const roster = await cmc.listRelationships(conn, { scopeStreamId: ':_cmc:apps:my-app:study-1' });
// roster = { relationships: [{ relationshipEventId, counterparty: { username, host }, peerSlug,
//            scopeStreamId, appCode, inviteEventId, mode, membership, features,
//            state: 'live' | 'ended', acceptedAt, endedAt, endedBy, time }], truncated }
// The core's own record of each accepted relationship on that stream (recursive), single-use
// and open-link alike: the roster of an open link. Identity and state only, no endpoint or token.
// state: 'live' (default), 'ended' or 'all'. endedBy: 'self' | 'counterparty' | 'unknown'.
// Works with a membership connection (a member reads the records of its teams' streams).
// `limit` (default 1000) bounds the events read; when `truncated`, page back with
// `toTime` set to the oldest record's `time` (first accept), or narrow with `fromTime`.
// Relationships accepted before the core wrote these records have none: use listInvites
// (single-use) or listInviteAccepters (owner) for those. Only events whose id the server
// made (`cmcrl_` prefix) are listed: on an older core a client could write the type itself.

const update = await cmc.proposeScopeUpdate(conn, {
  collectorStreamId: ':_cmc:apps:my-app:collectors:bob--pryv-me',
  newPermissions: [{ streamId: 'fertility', level: 'read' }, { streamId: 'cycle', level: 'read' }],
  message: { en: 'Adding cycle stream for sub-study.' }
});
// update = { scopeRequestEventId, remoteScopeRequestEventId, status }
// Waits for delivery by default (`waitForDelivery: false` to skip).
// ⚑ Hand `remoteScopeRequestEventId` to the user side (acceptScopeUpdate or the
// /cmc-scope-update hand-off): it is the request's id on the USER's account.
// `scopeRequestEventId` is your own trigger and cannot be answered.
// (renamed in 3.9.0 from `requestScopeUpdate` — that name now refers to
//  the user-side accept hand-off helper. Old name removed; importers
//  must use `proposeScopeUpdate`.)
```

**Requiring a verified email.** With `requireVerifiedEmail: true` the accept is refused while the accepting account's primary email address is not proved (`errorIds.VERIFIED_EMAIL_REQUIRED` on the accepter's side; the platform tells you nothing, and the link stays usable). `requestedPermissions` must ask `{ streamId: ':system:email', level: 'read' }`, with `mandatory: true` when `allowUserChoice` is set. Set it when you create the invite: a link carries the offer as it was then. The accepting platform enforces it when its service info has `features.cmcRequireVerifiedEmail`; an older one ignores it. **It is not a guarantee to you, even with the flag**: it is enforced on the accepter's side, stops ordinary clients and guides the person, but a person determined to can answer a link with a grant made by hand, and the address can change after the accept. Read the `verification/email` event next to the address through the grant each time you use the address.

#### Consumer side (the accepter)

> **Token class.** `consent/accept-cmc` and `consent/scope-update-cmc` writes require a **personal** access token server-side (Pryv.io rejects app/shared tokens with `400 invalid-operation` + `error.data.id === 'cmc-accept-requires-personal-token'`). If your app holds only an app/shared token, use the [accept hand-off helpers](#accept-hand-off-app-without-a-personal-token) instead of calling `acceptInvite` / `acceptScopeUpdate` directly.
>
> **Revoke uses the standard access-permission gate, not the personal-token gate.** `consent/revoke-cmc` is checked against `AccessLogic.canDeleteAccess` (which honours the `selfRevoke` feature permission on the target access). Apps holding a relationship's data-grant access can self-revoke directly via `cmc.revokeAcceptance(...)` / `cmc.revokeRelationship(...)`, no hand-off needed. The server rejects unauthorised revokes with `error.data.id === 'cmc-revoke-forbidden'`; the helpers throw `CmcError` with that id. An app token may delete the relationship accesses it created itself. On cores that allow it, an **app** token holding `contribute` or `manage` on a relationship's scope stream (the stream the invite or the accept was written on) may also end that relationship, including those the plugin minted (the back-channel on the accepting side, a membership seen from the member's side): a member's app can leave a group without the personal token. `read` or `create-only` on the scope is not enough, a shared token (a membership) never qualifies, and ending a member's membership stays the group's personal token's act. Earlier cores refuse those with `cmc-revoke-forbidden`: use a personal token there.

```js
const offer = await cmc.readOffer(capabilityUrl);
// offer = { requester: { username, host, displayName }, capabilityState, consent,
//           requestedPermissions, allowUserChoice, requireVerifiedEmail, accessType,
//           membership, mode, features }
// capabilityState: 'open', 'consumed' (a single-use link already accepted) or
// 'invalidated' (withdrawn by the requester); null when it could not be read.
// Show "already accepted" / "withdrawn" instead of a consent screen for the last two.
// accessType 'app': the grant is delegable (the requester can create sub-accesses
// from it, for example for the members of a group); say so on the consent screen.
// membership true: the requester asks to join YOUR group (see acceptMembership).

const accepted = await cmc.acceptInvite(conn, capabilityUrl, {
  scopeStreamId: ':_cmc:apps:my-app',      // REQUIRED — own scope stream where the trigger lands.
  extra: { chat: true, systemMessaging: true },
  accessName: 'my-app-grant',              // optional; not of a reserved shape (cmc.isReservedAccessName)
  offer                                    // the offer read above: not read a second time
  // grantedPermissions: [...]             // a subset of the offer, when offer.allowUserChoice
});
// accepted = { acceptEventId, dataGrantAccessId, counterparty, features }
// features: the offer's own request.features as the requester wrote it (offer.features),
// keys it left out stay absent (often { chat, reach }, no systemMessaging), {} when none.
// It is not the set the accept resolved; listAcceptedRelationships shows what the core recorded.
// Without `offer`, acceptInvite reads the offer itself (`pryv`: the pryv module for that
// read, as readOffer's opts.pryv). With it, the capability state, reach and counterparty
// come from that object as is: a stale offer is the caller's responsibility, and the
// server still enforces every check on the trigger.
// Waits for Phase-2 completion by default (~50-200ms).
// Pass `waitForCompletion: false` to return immediately as { ..., status: 'pending' }.
// While waiting, an events.getOne error on the trigger is thrown as is: the PryvError
// of conn.apiOne (not a CmcError), the server's error on err.innerObject (innerObject.id,
// e.g. 'unknown-resource') and in the message. The trigger is already written then and its
// id is not on the error: pass `waitForCompletion: false` and poll acceptEventId to keep it.
// No completion within completionTimeoutMs: CmcError 'cmc-capability-timeout'.
// Requires `conn` to be authenticated with a personal token (see hand-off helpers below).
// A link the offer read shows already accepted (single-use) or withdrawn throws
// CmcError 'cmc-capability-consumed' / 'cmc-capability-invalidated' before anything
// is written, so re-opening a used link leaves no failed trigger in the account.
// When the state cannot be read, the accept is written and the server decides.

await cmc.refuseInvite(conn, capabilityUrl, {
  scopeStreamId: ':_cmc:apps:my-app',
  reason: { en: 'not interested' }
});
// Same pre-check: a link already accepted or withdrawn throws before the refusal
// is written (an unreadable offer writes it and the server decides).

await cmc.revokeAcceptance(conn, {
  scopeStreamId: ':_cmc:apps:my-app',
  accessId: accepted.dataGrantAccessId,
  reason: { en: 'opting out' }
});
// Resolves { revokeEventId, status: 'completed' } and throws like revokeRelationship.

const relationships = await cmc.listAcceptedRelationships(conn, { scopeStreamId: cmc.appScope('my-app') });
// relationships = RelationshipRecord[]
// Active relationships only: an accept event whose `content.withdrawal` is set
// (the relationship ended: data grant deleted, revoked by either side, delegation
// detached) is left out. Pass `includeWithdrawn: true` to list those too, each with
// `withdrawal = { at, by, accessId?, revokeEventId?, relId? }` (null while active).
// Needs a core that records withdrawals; an older core leaves ended ones looking active.
// Failed accept triggers (refused by the server, no relationship) are always left out.
// `limit` (default 1000) caps the records returned; left-out events do not count
// against it, so several events.get calls may be made (pages of at least 100 events).

// Respond to a scope-update request from the provider. The id is the
// request's id on YOUR account (the provider gets it as remoteScopeRequestEventId).
const granted = await cmc.acceptScopeUpdate(conn, scopeRequestEventId);
// granted = { updateAcceptEventId, dataGrantAccessId, newPermissions, status, peerNotified }
// Resolves only once the server APPLIED the request's permissions to the grant;
// throws CmcError otherwise (err.id: 'cmc-scope-request-not-found', ...,
// or 'cmc-scope-update-not-applied' against a server that does not apply them).
// peerNotified: false = the grant changed but the provider could not be told yet.
// Waits up to 20 s by default (the core's own delivery attempt takes up to 15 s).
// err.id 'cmc-scope-update-outcome-unknown' = the wait ended before the core
// recorded an outcome: not a failure, do not answer again.
await cmc.refuseScopeUpdate(conn, scopeRequestEventId, { reason: { en: 'no thanks' } });
```

#### Relationship reach

With relationship reach (open-pryv.io 2.0.0-rc.112, off by default on every core: `cmc:reach:enabled`), an application the **requesting** account authorized obtains, through the consent grant, short-lived read-only accesses on the **accepting** account. The relationship carries it only when the offer says `request.features.reach: true` on a delegable invite (`accessType: 'app'`) and the accept says `features.reach: true`; a membership never has it. Server contract: the reach reference of open-pryv.io's CMC implementers guide.

The accepting user decides: `acceptInvite` sends reach only when asked, never because the offer carries it.

```js
const offer = await cmc.readOffer(capabilityUrl);
// offer.features.reach === true and offer.accessType === 'app': ask the user.

const accepted = await cmc.acceptInvite(conn, capabilityUrl, {
  scopeStreamId: ':_cmc:apps:my-app',
  features: { reach: true }               // only when the user agreed
});
// The accept trigger carries features { chat, systemMessaging, reach: true }.
// Throws CmcError 'cmc-reach-not-offered' before writing anything when the offer
// does not carry reach, is not accessType 'app', is a membership, or could not be read.
// listAcceptedRelationships() then shows features.reach as the core resolved it.
```

To turn it off, the accepting account writes a scope update on the relationship's collectors stream with `features: { reach: false }`. The core removes reach from its consent grant, deletes the reach accesses made through it, then tells the requesting core. It is never turned on again but by a new accept of an offer that carries it, so `turnReachOff` never sends `reach: true` nor any other feature (the server refuses those with `cmc-scope-update-feature-refused`). Personal token required.

```js
const [rel] = await cmc.listAcceptedRelationships(conn, { scopeStreamId: cmc.appScope('my-app') });
const off = await cmc.turnReachOff(conn, {
  scopeStreamId: rel.scopeStreamId,
  peerSlug: cmc.counterpartySlug(rel.counterparty)
  // or: collectorStreamId: ':_cmc:apps:my-app:collectors:<slug>'
  // accessId: the consent grant (default: the relationship's grant of that stream)
  // newPermissions: [...]                 // also change the grant's permissions
});
// off = { updateEventId, status, reachOff: true, dataGrantAccessId, dataGrantAccessRef, peerNotified }
// peerNotified: false (+ deliveryFailure) = reach is off here, the requesting core not told yet.
// Children left: status 'failed', childrenLeft: [accessId, ...], retrying: true.
//   Reach is already off on the grant (no new reach access is admitted), but those
//   reach accesses could not be deleted yet; the core retries the trigger by itself
//   and tells the requesting core once they are gone. Do not write it again.
// Other failures throw CmcError with the server's reason; 'cmc-scope-update-outcome-unknown'
// = the wait ended before the core recorded an outcome.
```

On the **requesting** account, an application that shows relationships from their records (`listRelationships`) gets the reach ids of one of them with `reachId` (server-side open-pryv.io 2.0.0-rc.114, `cmc.reachId`), to hand to a tool that reaches it. Any access that reads the record may call it (the personal access, or `read` on the relationship's scope stream); `relationshipReach` is not needed.

```js
const { relationships } = await cmc.listRelationships(conn, { scopeStreamId: ':_cmc:apps:my-app' });
const ids = await cmc.reachId(conn, relationships[0].relationshipEventId);
// ids = { id, scope, state, delegable, reach: true, sameCore }: the roster id ('p…') and scope ('g…') of
// cmc.reachRoster for that relationship; never an endpoint, token, username, host or stream id.
// state ('active' | 'ended') and delegable as the roster computes them (open-pryv.io 2.0.0-rc.115;
// absent from older cores): an ended relationship whose reach is still true is answered, so check
// ids.state === 'active' before a launch.
// null: the core's one refusal (404 unknown-resource): no such record, not readable by this
// access, a membership, or no reach on the relationship.
// Throws CmcError 'cmc-reach-disabled' (reach off on the core) or 'cmc-reach-rate-limited'
// (wait err.cause.innerObject.data.retryAfterSeconds); other errors as is, among them
// 'invalid-method' from a core older than 2.0.0-rc.114.
```

The reach methods themselves (`cmc.reachRoster`, `cmc.reachAccess`) are API methods of the requesting core, called with the application's connection (`conn.api([{ method: 'cmc.reachAccess', params: { id, scope } }])`); their error ids are in `cmc.errorIds` (see the error id catalogue above), among them `REACH_FORBIDDEN`, `REACH_RATE_LIMITED` (with `data.reason: 'accepting-core-cap'`: wait the `Retry-After`, 60 s) and `REACH_STAMP_REFUSED` (`data.reason` `'disabled'`, `'reach-off'` or `'too-many'`).

#### Accept hand-off (app without a personal token)

`acceptInvite` and `acceptScopeUpdate` post triggers that the server gates to **personal tokens only**. If your app holds only an app/shared access, hand the user off to app-web-user-account's `/cmc-accept` or `/cmc-scope-update` page: the user authenticates with their own credentials, the page writes the trigger with the fresh personal token, and the result is returned to your app via popup `postMessage` or `returnUrl` redirect.

Revoke does NOT need a hand-off — `cmc.revokeAcceptance` / `cmc.revokeRelationship` go through the standard `AccessLogic.canDeleteAccess` rule (which honours the `selfRevoke` feature permission on the target). Apps holding the relationship's data-grant access can self-revoke from any token class.

Two helper pairs, both ship in `@pryv/cmc@3.9`:

```js
// 1. URL only (caller drives navigation — custom popup, mobile deep-link, …).
const url = cmc.requestAcceptUrl({
  authUrl: 'https://account.pryv.me/cmc-accept',          // /cmc-accept route on the deployed app-web-user-account
  pryvApi: 'https://reg.pryv.me/',                        // recipient's Pryv API base
  capabilityUrl,                                           // from the requester's invite (out-of-band)
  scopeStreamId: ':_cmc:apps:my-app',                     // recipient's own :_cmc:apps:* stream
  accessName: 'my-app-grant'                              // optional
  // returnUrl: 'https://app.example.com/accepted'         // switches to redirect mode
});

// 2. Popup + postMessage (browser-only).
const result = await cmc.requestAccept({
  authUrl,
  pryvApi,
  capabilityUrl,
  scopeStreamId: ':_cmc:apps:my-app',
  // mode: 'popup' is the default. timeoutMs default: 10 min.
  expectedOrigin: 'https://account.example.com'     // recommended: the account app's origin
});
// result = { ok: true, acceptEventId }
// Only a message posted by the popup this call opened is trusted (`ev.source`);
// messages from any other window or frame are ignored. The origin is not compared
// to authUrl by default, since the account app may redirect to another origin.
// The source check proves which window posted, not what it currently displays (a
// popup navigated to hostile content, or a hostile frame opening the same window
// name `cmcAccept`, still passes), so set expectedOrigin whenever the account
// app's origin is known. Any absolute URL works (reduced to its origin: case,
// trailing slash and default port do not matter); an unparsable value rejects
// with CmcError id 'cmc-invalid-expected-origin'.
// Rejects with CmcError (id: 'cmc-accept-popup-closed' | 'cmc-accept-popup-blocked'
// | 'cmc-accept-timeout' | the server's `failure.reason` on ok:false).

// Or redirect mode (full-page navigation; the page returns by re-navigating to returnUrl):
await cmc.requestAccept({
  authUrl, pryvApi, capabilityUrl, scopeStreamId: ':_cmc:apps:my-app',
  returnUrl: 'https://app.example.com/accepted'   // → location.assign(returnUrl?cmcAcceptResult=<json>)
});
```

> **The platform may restrict redirect mode.** Since app-web-user-account 0.18.0, an operator can set a
> `returnPolicy` deciding which `returnUrl` origins `/cmc-accept` and `/cmc-scope-update` go back to by
> themselves; for another origin the page may show a "Return to {host}" link the user clicks (same
> result in the query), or only the outcome. Without a policy every http(s) `returnUrl` is followed.
> If you use redirect mode on such a platform, ask the operator to list your app's origin, or use popup
> mode, which the policy does not affect.

Scope-update hand-off (same shape, different page):

```js
// Browser flow — open the auth page and wait for the user to accept / refuse.
const result = await cmc.requestScopeUpdate({
  authUrl: 'https://account.pryv.me/cmc-scope-update',          // /cmc-scope-update route
  pryvApi: 'https://reg.pryv.me/',
  scopeRequestEventId: update.remoteScopeRequestEventId,        // the request's id on the USER's account
  // scopeStreamId is optional — defaults to the scope-request event's home stream
});
// result = { ok: true, updateEventId, action: 'accept' | 'refuse', peerNotified? }
// Same popup contract as requestAccept: only the opened popup's message is trusted,
// with the same residual risk (window name `cmcScopeUpdate`); set expectedOrigin
// whenever the account app's origin is known.
// Rejects with CmcError (id: 'cmc-scope-update-popup-closed' | 'cmc-scope-update-popup-blocked'
// | 'cmc-scope-update-timeout' | the server's `failure.reason` on ok:false).

// URL-only (caller drives navigation):
const url = cmc.requestScopeUpdateUrl({
  authUrl, pryvApi, scopeRequestEventId, returnUrl: 'https://app.example.com/done'
});
```

The `/cmc-accept` page is part of [app-web-user-account](https://github.com/pryv/app-web-user-account); operators serving Pryv.io's auth pages get it automatically. The result payload (popup or redirect) carries `{ type: 'cmc-accept-result', ok, acceptEventId }` on success and `{ ..., ok: false, reason }` on failure. It carries no data-grant endpoint: the accepter's accept record is stored without the access token, so no accepter-side result can hold one.

`acceptEventId` (and `dataGrantAccessId` from `acceptInvite`) are ids on the accepter's account. The requester's handle on the accept is the inbox arrival: call `waitForAccept` on the requester's connection to get `acceptInboxEventId` and `grantedAccessApiEndpoint`, the endpoint of the data grant.

#### Cross-direction (chat, system messages)

```js
await cmc.sendChat(conn, {
  scopeStreamId: ':_cmc:apps:my-app',
  peerSlug: cmc.counterpartySlug({ username: 'bob', host: 'pryv.me' }),
  content: 'Hello Bob.'
});
// Schema: { content: string } (1-10240 chars per data-types/message.json#chat-cmc).
// On a received message the server adds `from` ({ username, host }, the sender, checked
// by this core). A group member's reply also carries `sentBy` (the member who wrote it).
// Always show `from` as the author when present; `sentBy` beside a `from` is a statement
// by the sending core, not checked here: show it under `from` ("Practice, written by
// dr-who"), never as the author on its own. A `sentBy` without `from` is a member reply
// written on this account, stamped by this core. Clients never send either field.
// Never assume `sentBy.username`: depending on the group's setting, a reply may carry
// `sentBy: { pseudonym }` (a team member's stable id within the group, never an account)
// or no `sentBy` at all (typed `ChatSentBy`).

await cmc.sendSystemAlert(conn, {
  scopeStreamId: ':_cmc:apps:my-app',
  peerSlug,
  level: 'warning',
  title: { en: 'Battery low' },
  body: { en: 'Charge device before next sync.' },
  ackRequired: true,
  ackId: 'BAT-001'
});

await cmc.sendSystemAck(conn, {
  scopeStreamId: ':_cmc:apps:my-app',
  peerSlug,
  alertEventId,
  ackId: 'BAT-001'
});
```

#### Observation scopes

Use these helpers to build the Monitor scope for the add-on [`@pryv/monitor`](https://github.com/pryv/lib-js/tree/master/components/pryv-monitor#readme):

```js
const inboxScope = cmc.scopes.inbox();
// → { streams: [':_cmc:inbox'] }
const chatsScope = cmc.scopes.chats({ appCode: 'my-app' });
// → { streams: [':_cmc:apps:my-app:chats'] } (recursive)
const peerScope = cmc.scopes.chats({ appCode: 'my-app', peerSlug: 'bob--pryv-me' });
// → { streams: [':_cmc:apps:my-app:chats:bob--pryv-me'] } (narrowed)
const collectorsScope = cmc.scopes.collectors({ appCode: 'my-app', peerSlug });
```

Plug them into a `pryv.Monitor` to receive live updates:

```js
const monitor = new pryv.Monitor(conn, cmc.scopes.inbox())
  .on('event', (event) => {
    if (event.type === cmc.ET_ACCEPT) { /* a peer accepted */ }
    if (event.type === cmc.ET_REVOKE) { /* a peer revoked */ }
  });
await monitor.start();
```

#### Handling a revocation arrival

A revoke event's `content.accessId` is the **withdrawing side's** access id on
their own account, so it matches nothing locally. `cmc.revocationFromEvent`
normalizes the arrival onto the handles this account holds, and
`cmc.revocationMatches` tells you whether it concerns a relationship you are
tracking:

```js
const rev = cmc.revocationFromEvent(event);
// rev.side          'requester' | 'accepter' | null (older server)
// rev.localAccessId the access on THIS account that served the relationship
// rev.inviteEventId / offerEventId / acceptEventId / scopeStreamId
// rev.revokedAccessIds  local accesses the server already deleted
// rev.peerAccessId  their id, surfaced but not a local handle
// rev.revokedAt     when the withdrawing side issued it (seconds; null from an older peer)
// rev.superseded    'relationship-re-established' when the notice was dropped as stale, else null

if (rev.superseded != null) return;   // informational: keep your endpoints

// Match on the PER-RELATIONSHIP handle you stored when the accept arrived:
if (cmc.revocationMatches(rev, { accessId: relationship.backChannelAccessId })) {
  dropCachedEndpointsFor(relationship);   // those tokens are already dead
}
```

The accesses in `revokedAccessIds` are deleted by the server before the event is
readable, so there is nothing to `accesses.delete` yourself: drop the cached
endpoints instead. A notice the sender's server re-sent late can arrive after
the two parties accepted again: the receiving server records it but tears
nothing down when it names an earlier accept than the current one, marks the
arrival `content.superseded: 'relationship-re-established'` (surfaced as
`rev.superseded`), and keeps accesses created after `revokedAt`. Ignore a
superseded arrival: keep the endpoints you hold and do not present the
relationship as withdrawn (`revocationMatches` returns false for it). Otherwise
act on `revokedAccessIds`, not on the arrival alone.

**Match on the narrowest handle you have.** `revocationMatches` lets the most
specific identifier the two sides share decide, and does not fall through past
it: `accessId` → `acceptEventId` → `offerEventId` → `inviteEventId` →
`scopeStreamId`. This matters on an **open (multi-use) invite link**, where
every accepter's relationship carries the same `inviteEventId` and the same
`scopeStreamId` — those name the *link*, not the subject. Matching a revocation
on `inviteEventId` alone would therefore hit every other subject of the same
study. Either pass the `accessId` you stored per relationship, or add the peer
as a filter:

```js
cmc.revocationMatches(rev, { inviteEventId, from: rev.from && relationship.peer });
```

`from` is a filter rather than a match: a different peer returns false before
anything else is considered, and agreeing alone never proves a match. It is safe
to trust because the server stamps `from` on every inbox arrival.

On the requester side, a revocation's `acceptEventId` is the accepter's
accept-trigger id, not the `acceptInboxEventId` that `waitForAccept` returns.
Requester apps match on `accessId` or on `inviteEventId` with `from`, never by
passing `acceptInboxEventId` as `acceptEventId` (it would never match, and the
tier does not fall through).

Against a server that predates the receiver-side enrichment, `side` and
`localAccessId` are `null`, and the record carries only what that older server
sent — often just the peer's own `accessId` and `appCode`. There may then be no
shared identifier at all and `revocationMatches` returns false for everything;
fall back to `rev.from` plus your own bookkeeping.

#### Group accounts (membership)

A group (a practice, a research team) is an ordinary Pryv account. Its members
are other Pryv accounts: each joins with a membership, a CMC relationship in
which the member asks and a group administrator accepts, so the member holds an
access on the group's account. Members invite patients on the group's behalf
and read a patient's data under an access that names them, created by the
group's core; no backend is needed on the implementer's side. Requires cores
that support group membership on both the group's and the patients' side.

**Member side**

```js
const member = new pryv.Connection(memberApiEndpoint);   // the member's own account
const group = { username: 'practice', host: 'pryv.me' };

// 1. Ask to join: contribute on the group's team streams.
const request = await cmc.requestMembership(member, {
  group,
  scopeStreamIds: [':_cmc:apps:practice:team-a'],   // streams on the GROUP's account
  appCode: 'practice',
  displayName: 'Dr. Who'                            // how the administrator sees you
});
// request = { inviteEventId, capabilityUrl, mode: 'single-use', expiresAt, group }
// Show request.capabilityUrl as a QR code or a link to an administrator: nothing
// is delivered to the group automatically.

// 2. Wait for the administrator (a human: use a long timeout, or call again).
const joined = await cmc.waitForMembership(member, { group, appCode: 'practice', timeoutMs: 10 * 60 * 1000 });
const membership = new pryv.Connection(joined.membershipApiEndpoint);   // your access on the group's account
// Only an acceptance from `group` counts; anyone else accepting the link is ignored.
// When the arrival carries the server's `membership` marker, it must be true.

// 3. Invite a patient on the group's behalf. The grant must be delegable.
const invite = await cmc.createInvite(membership, {
  appCode: 'practice',
  scopeStreamId: ':_cmc:apps:practice:team-a',
  displayName: 'Practice',
  requestedPermissions: [{ streamId: 'diary', level: 'read' }],
  accessType: 'app'
});

// 4. Once the patient accepted: get an access on the patient's account.
try {
  const access = await cmc.requestMemberAccess(membership, {
    counterparty: { username: 'patient', host: 'pryv.me' },
    scopeStreamId: ':_cmc:apps:practice:team-a'      // the patient relationship's scope
    // permissions: [{ streamId: 'diary', level: 'read' }],   // default: the offer's streams at read
    //   (at create-only where the offer gives only create-only, on cores that support it)
    // expireAfter: 3600                                     // seconds; default 24 h, at most 7 days
  });
  // access = { triggerEventId, apiEndpoint, accessId, name, expires, attribution }
  const patient = new pryv.Connection(access.apiEndpoint);
} catch (err) {
  if (cmc.isMemberAccessRetryable(err)) { /* in flight or patient core unreachable: ask again shortly */ }
  // err.id: cmc.errorIds.MEMBER_ACCESS_* (see the catalogue above)
  // A refusal at write keeps the server's error.data on err.cause.innerObject.data:
  // MEMBER_ACCESS_RELATIONSHIP_NOT_FOUND with data.reason === 'offer-not-found'
  // means the group's invite to that patient was deleted: invite the patient again.
}

// 5. The group's patients: the roster of your teams' invites, open links included.
const { relationships } = await cmc.listRelationships(membership, { scopeStreamId: ':_cmc:apps:practice:team-a' });
// [{ counterparty: { username, host }, peerSlug, inviteEventId, mode, state: 'live', ... }]

// 6. Reply on a patient's chat (the patient's relationship has chat).
await cmc.sendChat(membership, {
  scopeStreamId: ':_cmc:apps:practice:team-a',
  peerSlug: relationships[0].peerSlug,
  content: 'Your results are in.'
});

// 7. Leave the group: the group's core deletes the accesses it created for you.
const left = await cmc.leaveMembership(member, { inviteEventId: request.inviteEventId });
// left = { revokeEventId, status: 'completed' }: it waits for the outcome and throws
// CmcError when the leave is refused or fails. Use a personal token, or (cores that
// allow it) an app token holding contribute or manage on the request's stream on your
// account (`:_cmc:apps:<appCode>` by default); otherwise cmc-revoke-forbidden.
// Before the administrator accepted there is nothing to leave: this throws
// cmc-capability-invalid, and the unaccepted request simply expires.
```

**Replying to a patient.** On cores that relay member chat, a member writes
`message/chat-cmc` with its membership connection on a patient's chat stream
under its teams (`sendChat` as above; `contribute` or `manage` on that stream,
a `create-only` membership cannot). The group's core sends it to the patient as
the group (`from` is the group) and stamps `content.sentBy`, the member's
`{ username, host }`, on both copies; a client-supplied `sentBy` or `from` is
dropped. On the patient's side show the group (`from`) as the author and
`sentBy` under it ("Practice, written by dr-who"): it is the group's core's
statement about which member wrote, not something the patient's core can check.
On the group's side a member reply has no `from`, and its `sentBy` is the
group's own core's stamp. The patient's answers land on
the same stream, readable by every member of the team. Members cannot update,
trash or delete chat messages (`cmc-member-channel-not-supported` on an update,
`cmc-protected-event-write` on a delete), nor chat with the group itself or with
another member. Past the core's per-membership budget the write is refused with
HTTP 429, `error.data.id === 'cmc-member-chat-rate-limited'` and a `Retry-After`
header: `sendChat` throws the API error as is, read
`err.innerObject.data.id`. A patient core older than this feature stores
`sentBy` as received, without checking its shape.

**What a reply discloses of the member** (cores from the open-pryv.io release
after 2.0.0-rc.98) is the group's setting `memberAttribution`, read and set by
the owner or a delegate administrator (personal token) with the plain API
methods `account.getGroupSettings` / `account.setGroupSettings`
(`conn.apiOne('account.setGroupSettings', { memberAttribution: 'pseudonym' },
'groupSettings')`, typed in `pryv`). `member` (the default): the patient
receives `sentBy: { username, host }`; `pseudonym`: `sentBy: { pseudonym }`
(`mp_` and 22 base64url characters, the same for one member across the
group's patients, never an account); `none`: no `sentBy`. The group's own copy
keeps the member's account, with `disclosure` (and the `pseudonym`) when less
was sent. So **never assume `sentBy.username`** on either side: show a
pseudonym as "a team member" and an absent `sentBy` as the group. The setting
covers chat only: the member access a member opens on a patient still names
the member. The patient's back-channel cannot change a member's reply on the
group's copy (`cmc-counterparty-not-author`).

`requestMemberAccess` is answered synchronously: the group's core creates the
access on the patient's account through the patient's grant and returns it in
the same response. The `apiEndpoint` carries a token; the server never stores
it, so do not log it, and ask again when it expires (asking again for the same
patient with the same permissions returns the same access while it is valid).
`attribution` is `'name-only'` when the patient's core predates the member
stamp: the access name still names the member. Against a group core without
member access the call throws `cmc-member-access-unsupported`; when the core
created the access but the answer arrived without its token (a proxy dropping
the field) it throws `cmc-member-access-token-missing`: ask again.

`requestMembership` checks before writing that every stream is a team stream
(`:_cmc:apps:<app>[:<path>]`, chats and collectors excluded), and throws
`cmc-membership-permissions-invalid` otherwise, as the server does.

A membership never has chat: `requestMembership` sends `features` as
`{ chat: false, systemMessaging: true }` by default, and the server treats
`chat` as false on a membership offer whatever is sent, so no chat channel is
created between the member and the group (replying on a patient's chat is a
different channel, see above). The group can still send system alerts to the
member.

**Administrator side** (the group's personal token, or a delegate's)

```js
const admin = new pryv.Connection(groupAdminApiEndpoint);

const offer = await cmc.readOffer(pastedOrScannedUrl);
// offer.membership === true; offer.requester is the member;
// offer.requestedPermissions lists the teams asked for (show them as checkboxes).

const accepted = await cmc.acceptMembership(admin, pastedOrScannedUrl, {
  scopeStreamId: ':_cmc:apps:practice',            // group's stream where the accept lands
  grantedScopes: [':_cmc:apps:practice:team-a']    // optional: a subset of the requested teams
});
// accepted = { acceptEventId, membershipAccessId, member }
// A request already accepted or withdrawn (offer.capabilityState) throws
// 'cmc-capability-consumed' / 'cmc-capability-invalidated' before anything is written.
// An ordinary offer throws cmc-membership-offer-expected.

await cmc.declineMembership(admin, pastedOrScannedUrl, { scopeStreamId: ':_cmc:apps:practice' });
// Same pre-check as refuseInvite: an accepted or withdrawn request throws before writing.

const members = await cmc.listMembers(admin);
// [{ membershipAccessId, member: { username, host, displayName? }, appCode, scopeStreamId,
//    scopes, requestedScopes, approvedBy, acceptEventId, created, expires }]
// member.displayName: the name the member gave in the request, when the core
// keeps it (absent on older memberships).

await cmc.revokeMembership(admin, {
  membershipAccessId: members[0].membershipAccessId,
  scopeStreamId: members[0].scopeStreamId
});
// Resolves { revokeEventId, status: 'completed' } and throws like revokeRelationship
// (waitForCompletion: false resolves right after the write). Use the group's personal
// token: an app token cannot end a membership (cmc-revoke-forbidden).
// The group's core then sweeps the accesses it created for that member on
// patients' accounts, and records the sweep:
const { items } = await cmc.listSweeps(admin, { membershipAccessId: members[0].membershipAccessId });
const sweep = await cmc.getSweepStatus(admin, items[0].sweepEventId);
// sweep = { status, reason, outcome: [{ childAccessId, result: 'deleted' | 'absent' | 'residual' }],
//           residuals: [{ counterparty, childAccessId, expires, reason }], uncovered, ... }
// reason: 'revoke' | 'accesses.delete' | 'expired' | 'narrowed' | 'detach' |
//         'account-deleted' | 'vanished' (the membership access was found gone
//         by the server's periodic check while accesses minted for it remained)
// uncovered: on a 'narrowed' sweep caused by deleting a team stream, the
//         stream(s) deleted (the record is then on the deleted stream's parent);
//         [] otherwise
```

A membership approved with a delegate's token ends when that delegation is
detached, unless the owner keeps it. Member-to-group chat and alerts are not
supported (`cmc-member-channel-not-supported`).

`listRelationships` on the group's streams is the roster of every patient who
accepted an invite there, open links included: a member sees the records of
the streams its membership covers, an administrator all of them. A record
turns `ended` when the relationship ends, whoever ended it.


### Examples

#### Full handshake (provider → consumer)

```js
const pryv = require('pryv');
const cmc = require('@pryv/cmc');

const provider = new pryv.Connection('https://t0kP@alice.pryv.me/');
const consumer = new pryv.Connection('https://t0kC@bob.pryv.me/');

// Alice issues an invite.
const invite = await cmc.createInvite(provider, {
  appCode: 'my-app',
  scopeStreamId: ':_cmc:apps:my-app:study-1',
  displayName: 'Dr. Alice',
  requestedPermissions: [{ streamId: 'fertility', level: 'read' }],
  consent: { en: 'I consent to share fertility data for this study.' },
  features: { chat: true }
});

// (Share invite.capabilityUrl with Bob out-of-band — QR / link / email.)

// Bob accepts.
const accepted = await cmc.acceptInvite(consumer, invite.capabilityUrl, {
  scopeStreamId: ':_cmc:apps:my-app',
  extra: { chat: true }
});

// Alice waits for Bob's accept arrival + reads Bob's data.
const arrived = await cmc.waitForAccept(provider, {
  fromUsername: accepted.counterparty.username,
  appCode: 'my-app'
});
const peerConn = new pryv.Connection(arrived.grantedAccessApiEndpoint);
const data = await peerConn.api([{ method: 'events.get', params: { streams: ['fertility'], limit: 100 } }]);
```


### Known limitation — `waitForAccept` identification

The accept arrival on `:_cmc:inbox` does **not** carry the requester's `inviteEventId` (the server-side `originalEventId` field is the capability-internal offer event id, not the trigger). `cmc.waitForAccept` therefore matches by `from.{username, host}` + `requesterAppCode` instead. If you don't know the accepter's username ahead of time (e.g. open-link mode where anyone with the URL may accept), poll the inbox yourself using `events.get` with `streams: [cmc.NS_INBOX]` and filter on what you do know.


## Contributing

See the [Pryv JavaScript library README](https://github.com/pryv/lib-js#contributing)


## License

[BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
