# Account-delegation client helpers for `pryv`

Account-delegation client-side helpers for the [Pryv JavaScript library](https://github.com/pryv/lib-js). Delegation lets one account (the **delegate**, "A") act on behalf of another (the **controlled** account, "B") through a delegate personal-access token (PAT) minted on B — for example a parent running a child's account, or a co-guardian added to an existing one. It is backed by the open-pryv.io `delegation` plugin (`delegations.*` API family).


## Usage

`@pryv/delegation` is a **sibling package** to `pryv` — imported separately, not attached to the `pryv` namespace. It uses a standard personal `pryv.Connection` to talk to the server.


### Importing

#### NPM

`npm install --save pryv @pryv/delegation`, then in your code:

```js
const pryv = require('pryv');
const { Delegation } = require('@pryv/delegation');
```

`@pryv/delegation` requires `pryv@^3.3.0` as a peer dependency.

#### `<script>` tag

`pryv-delegation.js` must be loaded **after** `pryv.js`. In browser bundles, pass the `pryv` module explicitly (needed by `openControlled`, which constructs a `Connection`):

```js
const delegation = Delegation.fromConnection(conn, { pryv: window.pryv });
```


## Concepts

A delegation relationship has two sides:

- **B — the controlled account.** Invites a delegate (`requestAttach`), lists its delegates (`listDelegates`), and is the **only** party that can authoritatively remove one (`detachDelegate`). Teardown requires a **genuine login** on B (see below).
- **A — the delegate.** Accepts or refuses an invite (`acceptAttach` / `refuseAttach`), lists the accounts it controls (`listControlled`), mints a token for one (`getToken` / `openControlled`), and can create brand-new controlled accounts (`createAccount`).

Every method maps to exactly one `delegations.*` API method, issued over the connection's batch call.


## Surface

Construct a client by wrapping a personal `pryv.Connection`:

```js
const delegation = Delegation.fromConnection(conn);
```

### B side (the controlled account)

```js
// Invite a delegate. Returns the pending invite record.
const invite = await delegation.requestAttach('parent-b');
// invite = { relId, delegate: { username }, status: 'invite', requestedAt, expiresAt }

// List your delegates (status: 'invite' | 'active').
const delegates = await delegation.listDelegates();
// [ { relId, delegate: { username, hostSlug }, status, requestedAt, activatedAt?, lastTokenIssuedAt? } ]

// Cancel a pending invite you issued (genuine-login-gated, see below).
await delegation.cancelInvite('parent-b');

// Remove a delegate — the authoritative teardown (genuine-login-gated).
await delegation.detachDelegate('parent-b');
```

### A side (the delegate)

```js
// Accept / refuse an invite you received.
const rel = await delegation.acceptAttach('kid-account');
// rel = { relId, controlled: { username }, status: 'active', activatedAt }
await delegation.refuseAttach('kid-account');

// List the accounts you control (status: 'invite' | 'active' | 'stale').
const controlled = await delegation.listControlled();
// [ { relId, controlled: { username, hostSlug }, status, requestedAt, activatedAt? } ]

// Dismiss a local 'stale' mirror (housekeeping — removes no authority).
await delegation.dismissControlled('old-account');

// Mint a delegate token for a controlled account.
const { token, apiEndpoint } = await delegation.getToken('kid-account');

// One-call "act as the controlled account": get a ready Connection onto B.
const kidConn = await delegation.openControlled('kid-account');
const events = await kidConn.apiOne('events.get', { limit: 20 }, 'events');

// Create a brand-new controlled account, active at birth.
const created = await delegation.createAccount({
  username: 'kid-account',
  email: 'guardian+kid@example.com', // optional
  password: 'a-strong-password',     // optional (random if omitted)
  core: 'core-2',                    // optional target core (default: your own)
  invitationToken: 'a-token',        // where the platform's registration needs one
  emailProof: proof                  // optional, see below
});
// created = { delegation: { relId, controlled: { username, hostSlug }, status: 'active', activatedAt }, apiEndpoint?,
//             emailStatus?, emailVerificationSent? }
```

`createAccount` with **no** `email`/`password` yields an account reachable only through delegates until a delegate sets a password.

**The email of a created account.** `emailStatus` says what became of `email` (absent when none was given, or from a core of an earlier release):

- `'asserted'`: the account's email, unproved, on a platform whose registration asks no proved address (as before).
- `'proved'`: the account's email, proved by `emailProof`. On a platform that requires a proved address at registration (`account.emailVerification.requireAtRegistration`), `emailProof` is the proof `POST {register}email-challenge/verify` answers once the address's owner gave the code mailed to it, as a registration sends it. A proof that is not valid is refused with `forbidden` (403) and `data.emailVerificationRequired: true`, and nothing is created.
- `'pending'`: on such a platform without `emailProof`. The account is created with no email; a verification link is mailed to the address (`emailVerificationSent` says whether it went out), and the address becomes the account's email once its holder opens it. Until then no password reset can reach the account.


## Limits and invitation tokens (core 2.0.0-rc.99 or later)

- **Invites expire** 30 days after they are made. An expired invite is left out of `listDelegates` / `listControlled` (an account-transfer invite stays listed for its owner), no longer blocks a new `requestAttach` to the same delegate, and `acceptAttach` on it throws `delegation-invite-expired` (410) and deletes it. Expired invites are deleted (at most 200 per call) by the requesting account's next `requestAttach` and by the next invite the delegate receives, accepts or refuses; `cancelInvite` and the lists delete none.
- **Pending invites are limited** on both sides (50 received by a delegate, 20 sent by an account, by default; set by the platform). Past either, `requestAttach` throws `delegation-too-many-pending-invites` (429) with `err.data.side`: `'received'` (the delegate must answer some of its invites first) or `'sent'` (cancel some of yours; `err.data.limit` gives the limit). Invites sent for an account transfer are outside both limits. An account already holding 1000 or more pending invites from earlier releases gets the same 429 for every new invite until enough have expired and been deleted. A `'received'` answer tells your account that the named account is at its limit.
- **`refuseAttach` refuses pending invites only:** on an active or stale relationship it throws `delegation-not-found` (404). A delegate leaves an active relationship through the controlled account's `detachDelegate`.
- **`createAccount` follows the registration policy** of the core that creates the account, unless the platform opts out: where registration needs an invitation token, pass `invitationToken` (a stored token is consumed, and given back if the creation fails); without a valid one the call rejects with `invitationToken-invalid` (400). While the platform setup is pending it rejects with `forbidden` (403). One account creates at most a set number of accounts a day (20 by default): past it, `delegation-too-many-accounts-created` (429, `err.data: { limit, retryAfterSeconds }`). An email already held by another account rejects with `item-already-exists` (409, `data: { email }`). A failed creation does not count toward the daily limit, except one refused for a wrong invitation token or for an email held by another account.
- `invitationToken-invalid`, `forbidden` and `item-already-exists` are not `delegation-*` ids: they reject as plain `pryv` API errors (`err.innerObject.id`), not as a `DelegationError`.
- The core marks `listDelegates` / `listControlled` answers cut at 20 000 entries of one status with `truncated: true`; these helpers return the array only.


## Detach requires a genuine login on B

When the delegate accepted cross-account consents for the account, the owner may keep some of them: `detachDelegate('parent-b', { keepAccessIds: ['<grant id>'] })` (core 2.0.0-rc.31 or later; each id must be a consent grant given through this relationship, named by its current id as `accesses.get` lists it, `<id>:<serial>` once updated and the bare id only when never updated, else `delegation-invalid-keep-list`, with `data.currentSerial` for an outdated id, and nothing changes: read the grants again). The others are withdrawn and their requesters told.

`detachDelegate` and `cancelInvite` remove a delegation relationship, so they require the account owner to be **genuinely logged in** to the controlled account — a delegate PAT or a control token is rejected. A delegated session therefore cannot walk away with, or tear down, the relationship on its own.

The rejection surfaces as a typed [`DelegationError`](#typed-errors) with `id === delegationErrorIds.GENUINE_LOGIN_REQUIRED`. Surface it distinctly in your UI:

```js
const { errorIds: delegationErrorIds } = require('@pryv/delegation');

try {
  await delegation.detachDelegate('parent-b');
} catch (err) {
  if (err.id === delegationErrorIds.GENUINE_LOGIN_REQUIRED) {
    // Prompt the account owner to sign in directly (not via a delegated
    // session) before retrying the detach.
  } else {
    throw err;
  }
}
```


## Typed errors

When a `delegations.*` call rejects with a `delegation-*` id, the method throws a `DelegationError` whose `.id` is one of `errorIds` (a stable, kebab-case mirror of the server-side catalogue). Match on the constant instead of parsing `error.message`. Non-delegation errors (transport, validation, auth) propagate unchanged.

```js
const { DelegationError, errorIds } = require('@pryv/delegation');
```

| Constant | String | When |
|---|---|---|
| `GENUINE_LOGIN_REQUIRED` | `delegation-genuine-login-required` | `detachDelegate` / `cancelInvite` called without a genuine B login. |
| `CHAIN_NOT_ALLOWED` | `delegation-chain-not-allowed` | From core 2.0.0-rc.98: `getToken` / `acceptAttach` / `createAccount` called with a delegate token (no delegation chains); use a sign-in of the account itself. `requestAttach` stays allowed. |
| `NOT_ACTIVE` | `delegation-not-active` | `getToken` on a torn-down / non-active relationship (mirror flips to `stale`). |
| `NOT_FOUND` | `delegation-not-found` | No relationship for the given username. |
| `ALREADY_EXISTS` | `delegation-already-exists` | `requestAttach` duplicates an existing invite/relationship. |
| `UNKNOWN_USERNAME` | `delegation-unknown-username` | The target username does not resolve to an account. |
| `SELF_NOT_ALLOWED` | `delegation-self-not-allowed` | An account may not delegate to itself. |
| `INVITE_EXPIRED` | `delegation-invite-expired` | `acceptAttach` on an expired invite (410). |
| `TOO_MANY_PENDING_INVITES` | `delegation-too-many-pending-invites` | From core 2.0.0-rc.99: `requestAttach` past the pending-invite limit (429, `data.side` `'received'` or `'sent'`). |
| `TOO_MANY_ACCOUNTS_CREATED` | `delegation-too-many-accounts-created` | From core 2.0.0-rc.99: `createAccount` past the daily limit (429 + `Retry-After`, `data: { limit, retryAfterSeconds }`). |
| `USERNAME_TAKEN` | `delegation-username-taken` | `createAccount` username already claimed. |
| `INVALID_USERNAME` | `delegation-invalid-username` | `createAccount` username does not follow the registration rules. |
| `INVALID_KEEP_LIST` | `delegation-invalid-keep-list` | `detachDelegate` `keepAccessIds` names an access that is not a consent grant of the relationship. |
| `UNKNOWN_CORE` | `delegation-unknown-core` | `createAccount` target `core` not known to the platform. |
| `CREATION_FAILED` | `delegation-creation-failed` | Account creation failed (rolled back). |
| `DELIVERY_FAILED` | `delegation-delivery-failed` | Cross-core delivery to the counterparty core failed. |
| `MIRROR_NOT_STALE` | `delegation-mirror-not-stale` | `dismissControlled` on a mirror that is not `stale`. |
| `PERSONAL_TOKEN_REQUIRED` | `delegation-personal-token-required` | A personal token was required but an app/shared token was used. |
| `DELEGATE_MISMATCH` | `delegation-delegate-mismatch` | Delegate identity does not match the recorded relationship. |

The `STATUS` export mirrors the relationship-status enum used in list entries: `STATUS.INVITE`, `STATUS.ACTIVE`, `STATUS.STALE`.


## Example

See [`examples/delegation-usage.js`](examples/delegation-usage.js) for a runnable end-to-end sample (parent creates a child account, mints a token, acts as the child, then detaches).


## Contributing

See the [Pryv JavaScript library README](https://github.com/pryv/lib-js#contributing)


## License

[BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
