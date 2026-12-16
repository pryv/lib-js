# Cross-account aggregation for `pryv` (experimental)

Read events from several Pryv.io accounts as one time-ordered list, in the browser or in Node.js, with one
`pryv.Connection` per account. Nothing is stored and nothing is written: each account is read with its own
access, and each event comes back tagged with the account it was read from.

**Experimental:** the API may change. Feedback is welcome on the [issue tracker](https://github.com/pryv/lib-js/issues).


## Usage

`@pryv/aggregate` is a **sibling package** to `pryv`: imported separately, not attached to the `pryv` namespace.
It needs `pryv` 3.26 or later.

```js
// npm install --save pryv @pryv/aggregate
const pryv = require('pryv');
const { Aggregate } = require('@pryv/aggregate');

const aggregate = new Aggregate([apiEndpointOfAlice, apiEndpointOfBob, connectionToCarol]);

const { events, errors, complete, cursor } = await aggregate.getEvents({
  streams: ['heart'],
  types: ['frequency/bpm'],
  limit: 50
});
for (const { source, event } of events) {
  // source: the account the event was read from (its API endpoint, without the token)
}
```

- `events` holds the 50 most recent events over all the accounts, newest first (`sortAscending: true` for oldest
  first). Events with the same `time` come in the order of the accounts in the list.
- Without `limit` nor a time window, 20 events are returned, as the API does. With a time window (`fromTime` /
  `toTime`) and no `limit`, every event of the window is returned.
- An account that cannot be read (revoked access, network, another core) does not fail the call: it is listed
  in `errors` (`{ source, kind, id, status, message, error }`, `kind` one of `auth`, `wrong-core`, `network`,
  `timeout`, `api`, `paging-limit`) and `complete` is false. Pass `{ onError: 'throw' }` to fail instead: the
  first error rejects the call (with a `source` property) and the other requests are cancelled.
- Next page: `aggregate.getEvents(sameParams, { cursor })`. The cursor holds account keys and counts only (no
  token) and can be kept as JSON. **When to stop:** when `cursor` is null (every account was read to its end), or
  when a call returns fewer events than its `limit`. In the second case every account that could be read was
  read to its end; the accounts still open in the cursor are those listed in `errors`, and a call with that
  cursor retries only them (it returns no event while they keep failing). So a "load more" loop is
  `do { ... } while (cursor != null && events.length === limit)`, never `while (cursor != null)` alone.
- A large time window: `for await (const { source, event } of aggregate.eventsIterator(params))` reads page by
  page and keeps at most one page of events per account in memory (plus the ids of its last two pages, to drop an
  event repeated by a shifted page). `iterator.errors` and `iterator.cursor()` give the state so far; `break`
  stops further requests. Calls to `next()` made before the previous one settled are queued.
- `aggregate.getStreams()` returns each account's streams, per account (`{ streams: [{ source, streams }], errors,
  complete }`).
- `{ signal, timeoutMs }` work as on a connection: the timeout applies to each request (a source that times out is
  listed in `errors`), aborting the signal cancels the whole call. Each connection's own options still apply.

Event and stream ids are those of each account and may repeat across accounts: identify an event by
`source` + `event.id`.

### Sources

Each source is one of:

- an API endpoint string (`https://{token}@host/...`);
- a `pryv.Connection`;
- `{ key, connection }` or `{ key, apiEndpoint }`: `key` is your own identifier for the account (a patient id,
  say), used in results, errors and cursors instead of the endpoint. It may not contain `@`.

Two sources for the same account need distinct `key`s. Options of the constructor: `concurrency` (requests in
flight at once over all sources, default 6), `onError` (`'partial'` or `'throw'`), `pryv` (the module, where
`require('pryv')` is not available).

### Options of `getEvents()` and `eventsIterator()`

`limit` and `sortAscending` (read from the params object first), `pageSize` (the `limit` of each request; by
default about twice the share of each account in `limit`, at least 20 but never more than `limit` nor 1000, and
200 without `limit`), `cursor`, `onError`, `signal`, `timeoutMs`.


## Where the connections come from

Any `pryv.Connection` works. With `@pryv/delegation`:

```js
const controlled = await delegation.listControlled();
const connections = await Promise.all(controlled
  .filter((c) => c.status === 'active')
  .map((c) => delegation.openControlled(c.controlled.username)));
const aggregate = new Aggregate(connections);
```

With `@pryv/cmc`, use the endpoints your app received when each invite was accepted
(`grantedAccessApiEndpoint`), or the ones `requestMemberAccess` returns to a group member.


## Limits

- Read only.
- Pages are read with `skip`: an account that changes while it is read can repeat or hide an event at a page
  boundary (a repeated event is dropped within one call when the pages shifted by less than a page, not across
  two calls joined by a cursor), and an account
  cannot be paged past about 100000 events in one query (the account is then listed with `kind: 'paging-limit'`).
- The same query is sent to every account. If stream ids differ per account, pass a function:
  `aggregate.getEvents((source) => paramsFor(source.key), { limit: 50 })` (return `null` to leave an account out).
  It also keeps one account's stream ids from being sent to another account's server.
- `skip` (use the cursor), `includeDeletions` and `auth` are refused: each account is read with its own access,
  and a token in the params would be sent to every account's server.
- After a failure in `throw` mode or an abort, no further request is started.
- Clocks are not reconciled between accounts: events are ordered by their stored `time`.
- An account reached on another core than its own is reported (`kind: 'wrong-core'`), not followed: build its
  connection with `service.apiEndpointFor(username, token)`. (With a `pryv` earlier than 3.26, such an account is
  reported as `kind: 'api'`, "Cannot find .meta in response.")
- Not included yet: deletions, live updates, a browser `<script>` bundle (use a bundler; ES2020 or later).


## Contributing

See the [Pryv JavaScript library README](https://github.com/pryv/lib-js#contributing)


## License

[BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
