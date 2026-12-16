/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, afterEach, expect, pryv */

const util = require('util');
const { Aggregate, classifyError } = require('../src');

/**
 * [AGGX] `Aggregate` over real `pryv.Connection`s, `fetch` stubbed: each
 * account is an endpoint with its own token, events and behaviour.
 */

const HOST = (h) => `https://${h}.agg.test.local`;

function account (host, path, token, pairs, opts = {}) {
  return {
    endpoint: HOST(host) + path,
    apiEndpoint: 'https://' + token + '@' + host + '.agg.test.local' + path,
    token,
    events: pairs.map(([time, id]) => ({ id, time, type: 'note/txt', streamIds: ['heart'], content: id })),
    ...opts
  };
}

describe('[AGGX] Aggregate over stubbed accounts', function () {
  let realFetch;
  let requests;
  let inFlight;
  let maxInFlight;

  /**
   * Every request is recorded: `{ url, auth, calls, signal }`.
   * Account options: `mode` ('auth' | 'wrong-core' | 'network' | 'hang'),
   * `failOn` (the nth request fails as a network error), `delay` (ms),
   * `streams` (the stream ids it has).
   */
  function stubFetch (accounts) {
    if (realFetch == null) realFetch = global.fetch;
    requests = [];
    inFlight = 0;
    maxInFlight = 0;
    const byEndpoint = new Map(accounts.map((a) => [a.endpoint, a]));
    global.fetch = async function (url, options) {
      const acct = byEndpoint.get(String(url));
      const calls = JSON.parse(options.body);
      const record = { url: String(url), auth: options.headers.Authorization, calls, signal: options.signal };
      requests.push(record);
      if (acct == null) throw new TypeError('fetch failed');
      acct.count = (acct.count || 0) + 1;
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await wait(acct.mode === 'hang' ? null : (acct.delay ?? 2), options.signal);
        if (acct.mode === 'network' || acct.failOn === acct.count) throw new TypeError('fetch failed');
        const meta = { serverTime: Date.now() / 1000 };
        if (acct.mode === 'auth') {
          return answer(403, { error: { id: 'invalid-access-token', message: 'Cannot find access from token.' }, meta });
        }
        if (acct.mode === 'wrong-core') {
          return answer(421, { error: { id: 'wrong-core', message: 'User is hosted on a different core.', coreUrl: HOST('core-z') + '/' } });
        }
        return answer(200, { results: calls.map((c) => handle(acct, c)), meta });
      } finally {
        inFlight--;
      }
    };
  }

  function answer (status, body) {
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  }

  function wait (ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const timer = ms == null ? null : setTimeout(resolve, ms);
      signal?.addEventListener('abort', () => {
        if (timer != null) clearTimeout(timer);
        reject(signal.reason);
      }, { once: true });
    });
  }

  function handle (acct, { method, params }) {
    if (method === 'streams.get') return { streams: (acct.streams || ['heart']).map((id) => ({ id, name: id, children: [] })) };
    if (method !== 'events.get') return { error: { id: 'invalid-method' } };
    if (params.streams != null && acct.streams != null && !params.streams.every((s) => acct.streams.includes(s))) {
      return { error: { id: 'unknown-referenced-resource', message: 'Unknown stream' } };
    }
    const asc = params.sortAscending === true;
    const sorted = acct.events.slice().sort((a, b) => {
      if (a.time !== b.time) return asc ? a.time - b.time : b.time - a.time;
      return asc ? (a.id < b.id ? -1 : 1) : (a.id < b.id ? 1 : -1);
    });
    const skip = params.skip || 0;
    return { events: sorted.slice(skip, params.limit == null ? undefined : skip + params.limit) };
  }

  afterEach(function () {
    if (realFetch) global.fetch = realFetch;
    realFetch = null;
  });

  async function caught (promise) {
    try {
      await promise;
    } catch (e) {
      return e;
    }
    throw new Error('expected a rejection');
  }

  const eventsGets = () => requests.filter((r) => r.calls[0].method === 'events.get');
  const ids = (res) => res.events.map(({ source, event }) => source.split('/')[2].split('.')[0] + ':' + event.id);

  function three () {
    return [
      account('a', '/alice/', 'ckaggtokenaaaaaaaaaaaaaaa1', [[10, 'a1'], [7, 'a2'], [4, 'a3'], [1, 'a4']]),
      account('b', '/bob/', 'ckaggtokenbbbbbbbbbbbbbbb2', [[9, 'b1'], [8, 'b2'], [3, 'b3']]),
      account('c', '/carol/', 'ckaggtokencccccccccccccccc3', [[6, 'c1'], [5, 'c2'], [2, 'c3'], [0, 'c4']])
    ];
  }

  it('[AGG1] each request carries only its own token, to its own endpoint; merged in time order', async () => {
    const accts = three();
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    expect(aggregate.sources.map((s) => s.key)).to.deep.equal(accts.map((a) => a.endpoint));
    const res = await aggregate.getEvents({ limit: 6 }, { pageSize: 2 });
    expect(ids(res)).to.deep.equal(['a:a1', 'b:b1', 'b:b2', 'a:a2', 'c:c1', 'c:c2']);
    expect(res.complete).to.equal(true);
    expect(requests.length).to.be.above(0);
    for (const r of requests) {
      const acct = accts.find((a) => a.endpoint === r.url);
      expect(acct, r.url).to.not.equal(undefined);
      expect(r.auth).to.equal(acct.token);
    }
  });

  it('[AGG2] every page has an explicit skip and limit; the caller\'s time window is sent unchanged', async () => {
    const accts = three();
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    const res = await aggregate.getEvents({ fromTime: 0, toTime: 100, streams: ['heart'] }, { pageSize: 2 });
    expect(res.events).to.have.length(11);
    for (const r of eventsGets()) {
      const p = r.calls[0].params;
      expect(p.skip).to.be.a('number');
      expect(p.limit).to.equal(2);
      expect(p.fromTime).to.equal(0);
      expect(p.toTime).to.equal(100);
      expect(p.streams).to.deep.equal(['heart']);
      expect(p.sortAscending).to.equal(false);
    }
    // a large limit: the default page size stays bounded
    requests.length = 0;
    await aggregate.getEvents({ limit: 1000000 });
    for (const r of eventsGets()) expect(r.calls[0].params.limit).to.equal(1000);
    // a small limit: never more than the limit
    requests.length = 0;
    await aggregate.getEvents({ limit: 3 });
    for (const r of eventsGets()) expect(r.calls[0].params.limit).to.equal(3);
  });

  it('[AGG3] the concurrency cap holds over all sources', async () => {
    const accts = [];
    for (let i = 0; i < 10; i++) accts.push(account('h' + i, '/u' + i + '/', 'ckaggtokenconcurrency00000' + i, [[i, 'e' + i]], { delay: 15 }));
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint), { concurrency: 3 });
    const res = await aggregate.getEvents({ limit: 10 });
    expect(res.events).to.have.length(10);
    expect(maxInFlight).to.equal(3);
  });

  it('[AGG4] a revoked access: the others are returned, the source is in errors as auth', async () => {
    const accts = three();
    accts[1].mode = 'auth';
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    const res = await aggregate.getEvents({ limit: 20 });
    expect(ids(res)).to.deep.equal(['a:a1', 'a:a2', 'c:c1', 'c:c2', 'a:a3', 'c:c3', 'a:a4', 'c:c4']);
    expect(res.complete).to.equal(false);
    expect(res.errors).to.have.length(1);
    expect(res.errors[0]).to.include({ source: accts[1].endpoint, kind: 'auth', id: 'invalid-access-token' });
    // fewer events than the limit: every readable account was read to its end; the cursor
    // keeps the failed one, and a call with it retries only that account
    expect(res.cursor.sources).to.deep.equal({
      [accts[0].endpoint]: { skip: 4, exhausted: true },
      [accts[1].endpoint]: { skip: 0, exhausted: false },
      [accts[2].endpoint]: { skip: 4, exhausted: true }
    });
    requests.length = 0;
    const again = await aggregate.getEvents({ limit: 20 }, { cursor: res.cursor });
    expect(again.events).to.have.length(0);
    expect(again.errors.map((e) => e.source)).to.deep.equal([accts[1].endpoint]);
    expect(again.cursor).to.deep.equal(res.cursor);
    expect(requests.map((r) => r.url)).to.deep.equal([accts[1].endpoint]);
  });

  it('[AGGW] a wrong-core answer: kind wrong-core, status 421, the coreUrl is not followed', async () => {
    const accts = three();
    accts[2].mode = 'wrong-core';
    stubFetch(accts);
    const res = await new Aggregate(accts.map((a) => a.apiEndpoint)).getEvents({ limit: 3 });
    expect(ids(res)).to.deep.equal(['a:a1', 'b:b1', 'b:b2']);
    expect(res.errors).to.have.length(1);
    expect(res.errors[0]).to.include({ source: accts[2].endpoint, kind: 'wrong-core', id: 'wrong-core', status: 421 });
    expect(requests.filter((r) => r.url.includes('core-z'))).to.have.length(0);
  });

  it('[AGG5] network failure and per-request timeout', async () => {
    const accts = three();
    accts[0].mode = 'network';
    accts[1].mode = 'hang';
    stubFetch(accts);
    const res = await new Aggregate(accts.map((a) => a.apiEndpoint)).getEvents({ limit: 20 }, { timeoutMs: 40 });
    expect(ids(res)).to.deep.equal(['c:c1', 'c:c2', 'c:c3', 'c:c4']);
    const kinds = Object.fromEntries(res.errors.map((e) => [e.source, e.kind]));
    expect(kinds).to.deep.equal({ [accts[0].endpoint]: 'network', [accts[1].endpoint]: 'timeout' });
  });

  it('[AGG6] the caller\'s abort rejects the whole call with its reason', async () => {
    const accts = three();
    accts[1].mode = 'hang';
    stubFetch(accts);
    const controller = new AbortController();
    const reason = new Error('user left the page');
    setTimeout(() => controller.abort(reason), 30);
    const e = await caught(new Aggregate(accts.map((a) => a.apiEndpoint)).getEvents({ limit: 5 }, { signal: controller.signal }));
    expect(e).to.equal(reason);
    // already aborted: no request at all
    requests.length = 0;
    const e2 = await caught(new Aggregate(accts.map((a) => a.apiEndpoint)).getEvents({ limit: 5 }, { signal: controller.signal }));
    expect(e2).to.equal(reason);
    expect(requests).to.have.length(0);
  });

  it('[AGG7] onError throw: the first error rejects, tagged with its source; the other requests are cancelled', async () => {
    const accts = three();
    accts[0].mode = 'hang';
    accts[1].mode = 'auth';
    stubFetch(accts);
    const e = await caught(new Aggregate(accts.map((a) => a.apiEndpoint), { onError: 'throw' }).getEvents({ limit: 5 }));
    expect(e).to.be.instanceOf(pryv.PryvError);
    expect(e.source).to.equal(accts[1].endpoint);
    expect(classifyError(e).kind).to.equal('auth');
    const hanging = requests.find((r) => r.url === accts[0].endpoint);
    expect(hanging.signal.aborted).to.equal(true);
  });

  it('[AGG8] a failure on a refill: what the source gave stays, its cursor position is kept', async () => {
    const accts = three();
    accts[0].failOn = 2;
    stubFetch(accts);
    const res = await new Aggregate(accts.map((a) => a.apiEndpoint)).getEvents({ limit: 20 }, { pageSize: 2 });
    expect(ids(res)).to.deep.equal(['a:a1', 'b:b1', 'b:b2', 'a:a2', 'c:c1', 'c:c2', 'b:b3', 'c:c3', 'c:c4']);
    expect(res.errors.map((e) => [e.source, e.kind])).to.deep.equal([[accts[0].endpoint, 'network']]);
    expect(res.cursor.sources[accts[0].endpoint]).to.deep.equal({ skip: 2, exhausted: false });
    expect(res.cursor.sources[accts[2].endpoint]).to.deep.equal({ skip: 4, exhausted: true });
  });

  it('[AGG9] cursor: two reads of 5 equal one of 10; null at the end; another order is refused', async () => {
    const accts = three();
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    const whole = await aggregate.getEvents({ limit: 10 });
    const first = await aggregate.getEvents({ limit: 5 });
    expect(first.cursor).to.not.equal(null);
    const second = await aggregate.getEvents({ limit: 5 }, { cursor: first.cursor });
    expect(ids(first).concat(ids(second))).to.deep.equal(ids(whole));
    const rest = await aggregate.getEvents({ limit: 50 }, { cursor: second.cursor });
    expect(ids(rest)).to.deep.equal(['c:c4']);
    expect(rest.cursor).to.equal(null);
    // the cursor survives JSON
    const again = await aggregate.getEvents({ limit: 5 }, { cursor: JSON.parse(JSON.stringify(first.cursor)) });
    expect(ids(again)).to.deep.equal(ids(second));
    const e = await caught(aggregate.getEvents({ limit: 5, sortAscending: true }, { cursor: first.cursor }));
    expect(e).to.be.instanceOf(TypeError);
    const e2 = await caught(aggregate.getEvents({ limit: 5, skip: 5 }));
    expect(e2.message).to.include('cursor');
    const e3 = await caught(aggregate.getEvents({ includeDeletions: true }));
    expect(e3).to.be.instanceOf(TypeError);
    // a token in the params would go to every account: refused, without printing it
    requests.length = 0;
    for (const call of [
      () => aggregate.getEvents({ auth: accts[0].token, limit: 5 }),
      () => aggregate.getEvents(() => ({ auth: accts[0].token }), { limit: 5 }),
      () => aggregate.eventsIterator({ auth: accts[0].token }).next(),
      () => aggregate.getStreams({ auth: accts[0].token })
    ]) {
      const e4 = await caught(Promise.resolve().then(call));
      expect(e4).to.be.instanceOf(TypeError);
      expect(e4.message).to.include('auth');
      expect(e4.message).to.not.include(accts[0].token);
    }
    expect(requests).to.have.length(0);
  });

  it('[AGGA] function params: per-source params, null leaves a source out', async () => {
    const accts = three();
    accts[0].streams = ['heart-a'];
    accts[2].streams = ['heart-c'];
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    const streamOf = { [accts[0].endpoint]: 'heart-a', [accts[2].endpoint]: 'heart-c' };
    const res = await aggregate.getEvents(
      (source) => streamOf[source.key] == null ? null : { streams: [streamOf[source.key]], limit: 1, skip: 3 },
      { limit: 4, sortAscending: true }
    );
    expect(ids(res)).to.deep.equal(['c:c4', 'a:a4', 'c:c3', 'a:a3']);
    expect(requests.filter((r) => r.url === accts[1].endpoint)).to.have.length(0);
    for (const r of eventsGets()) {
      expect(r.calls[0].params.streams).to.deep.equal([streamOf[r.url]]);
      expect(r.calls[0].params.sortAscending).to.equal(true);
    }
    expect(Object.keys(res.cursor.sources)).to.deep.equal([accts[0].endpoint, accts[2].endpoint]);
    // the same stream ids for all: an account without them is an api error
    const res2 = await aggregate.getEvents({ streams: ['heart-a'], limit: 3 });
    expect(res2.errors.map((e) => [e.source, e.kind, e.id])).to.deep.equal([[accts[2].endpoint, 'api', 'unknown-referenced-resource']]);

    // a source left out keeps its position, and the cursor is not null while it is not read to its end
    accts[0].streams = accts[2].streams = null;
    const start = await aggregate.getEvents({ limit: 2 });
    expect(start.cursor.sources[accts[1].endpoint]).to.deep.equal({ skip: 1, exhausted: false });
    const rest = await aggregate.getEvents((source) => source.key === accts[1].endpoint ? null : {}, { limit: 50, cursor: start.cursor });
    expect(rest.events).to.have.length(7);
    expect(rest.cursor).to.not.equal(null);
    expect(rest.cursor.sources[accts[1].endpoint]).to.deep.equal({ skip: 1, exhausted: false });
    const last = await aggregate.getEvents({ limit: 50 }, { cursor: rest.cursor });
    expect(ids(last)).to.deep.equal(['b:b2', 'b:b3']);
    expect(last.cursor).to.equal(null);
  });

  it('[AGGB] no token in results, errors or cursors; keys with "@" and duplicate keys are refused', async () => {
    const accts = three();
    accts[0].mode = 'auth';
    accts[1].mode = 'wrong-core';
    const extra = account('d', '/dan/', 'ckaggtokendddddddddddddddd4', [], { mode: 'hang' });
    const net = account('e', '/eve/', 'ckaggtokeneeeeeeeeeeeeeeee5', [], { mode: 'network' });
    const all = accts.concat([extra, net]);
    stubFetch(all);
    const aggregate = new Aggregate(all.map((a) => a.apiEndpoint));
    const res = await aggregate.getEvents({ limit: 3 }, { timeoutMs: 30 });
    expect(res.errors.map((e) => e.kind).sort()).to.deep.equal(['auth', 'network', 'timeout', 'wrong-core']);
    const text = JSON.stringify(res) + JSON.stringify(res.errors.map((e) => e.message)) + JSON.stringify(res.cursor) +
      JSON.stringify(aggregate.sources.map((s) => s.key)) +
      // the errors' hidden fields (the server's answer) and stacks too
      util.inspect(res, { depth: null, showHidden: true }) + res.errors.map((e) => e.error?.stack).join('\n') +
      // logging or serializing the aggregate itself
      JSON.stringify(aggregate) + util.inspect(aggregate, { depth: null });
    for (const a of all) expect(text).to.not.include(a.token);
    expect(aggregate.sources[0].connection.token).to.equal(all[0].token);

    expect(() => new Aggregate([{ key: 'tok@host', apiEndpoint: all[0].apiEndpoint }])).to.throw(TypeError, '@');
    expect(() => new Aggregate([{ key: '__proto__', apiEndpoint: all[0].apiEndpoint }])).to.throw(TypeError, '__proto__');
    const sameAccount = 'https://ckaggtokenother000000000009@a.agg.test.local/alice/';
    let e;
    try {
      // eslint-disable-next-line no-new
      new Aggregate([all[0].apiEndpoint, sameAccount]);
    } catch (err) {
      e = err;
    }
    expect(e.message).to.include('key');
    expect(e.message).to.not.include(all[0].token);
    expect(() => new Aggregate([{ key: 'one', apiEndpoint: all[0].apiEndpoint }, { key: 'two', apiEndpoint: sameAccount }])).to.not.throw();
    expect(() => new Aggregate(['not an endpoint ckaggtokenaaaaaaaaaaaaaaa1'])).to.throw(TypeError, 'source 0');
    try {
      // eslint-disable-next-line no-new
      new Aggregate(['https://ck@@bad']);
    } catch (err) {
      expect(err.message).to.not.include('ck@@bad');
    }
  });

  it('[AGGC] getStreams: per source, one failing', async () => {
    const accts = three();
    accts[0].streams = ['heart', 'sleep'];
    accts[1].mode = 'auth';
    stubFetch(accts);
    const res = await new Aggregate(accts.map((a) => a.apiEndpoint)).getStreams({ state: 'all' });
    expect(res.streams.map((s) => [s.source, s.streams.map((x) => x.id)])).to.deep.equal([
      [accts[0].endpoint, ['heart', 'sleep']],
      [accts[2].endpoint, ['heart']]
    ]);
    expect(res.errors.map((e) => [e.source, e.kind])).to.deep.equal([[accts[1].endpoint, 'auth']]);
    expect(res.complete).to.equal(false);
    for (const r of requests) expect(r.calls[0]).to.deep.equal({ method: 'streams.get', params: { state: 'all' } });
  });

  it('[AGGD] eventsIterator: the same sequence as getEvents; break stops further requests', async () => {
    const accts = three();
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    const whole = await aggregate.getEvents({ fromTime: 0, toTime: 100 }, { pageSize: 1 });
    const seq = [];
    for await (const item of aggregate.eventsIterator({ fromTime: 0, toTime: 100 }, { pageSize: 1 })) seq.push(item);
    expect(seq).to.deep.equal(whole.events);

    requests.length = 0;
    const iter = aggregate.eventsIterator({ fromTime: 0, toTime: 100 }, { pageSize: 1 });
    let n = 0;
    for await (const item of iter) {
      expect(item.source).to.be.a('string');
      if (++n === 2) break;
    }
    const after = requests.length;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests.length).to.equal(after);
    expect(after).to.equal(4);
    expect(iter.cursor().sources[accts[0].endpoint].skip).to.equal(1);
    expect((await iter.next()).done).to.equal(true);
  });

  it('[AGGE] Connection and { key, connection } sources; classifyError on plain errors', async () => {
    const accts = three();
    stubFetch(accts);
    const conn = new pryv.Connection(accts[1].apiEndpoint);
    const aggregate = new Aggregate([
      { key: 'patient-a', apiEndpoint: accts[0].apiEndpoint },
      conn,
      { key: 'patient-c', connection: new pryv.Connection(accts[2].apiEndpoint) }
    ]);
    expect(aggregate.sources.map((s) => s.key)).to.deep.equal(['patient-a', accts[1].endpoint, 'patient-c']);
    expect(aggregate.sources[1].connection).to.equal(conn);
    const res = await aggregate.getEvents({ limit: 2 });
    expect(res.events.map((e) => e.source)).to.deep.equal(['patient-a', accts[1].endpoint]);
    expect(() => new Aggregate([{ connection: conn, apiEndpoint: accts[0].apiEndpoint }])).to.throw(TypeError);
    expect(() => new Aggregate([42])).to.throw(TypeError);
    expect(() => new Aggregate([], { concurrency: 0 })).to.throw(TypeError);
    expect(await new Aggregate([]).getEvents()).to.deep.equal({ events: [], errors: [], complete: true, cursor: null });

    const timeout = new Error('t');
    timeout.name = 'TimeoutError';
    expect(classifyError(timeout)).to.deep.equal({ kind: 'timeout' });
    expect(classifyError(new TypeError('fetch failed'))).to.deep.equal({ kind: 'network' });
    expect(classifyError({ innerObject: { id: 'forbidden' } })).to.deep.equal({ kind: 'auth', id: 'forbidden' });
    expect(classifyError(new Error('Cannot find .meta in response.'))).to.deep.equal({ kind: 'api' });
    expect(classifyError(null)).to.deep.equal({ kind: 'api' });
    expect(classifyError({ status: 401 })).to.deep.equal({ kind: 'auth', status: 401 });
    const aborted = new Error('aborted');
    aborted.name = 'AbortError';
    expect(classifyError(aborted)).to.deep.equal({ kind: 'network' });

    // keys named like Object.prototype members survive the cursor and its JSON
    const named = new Aggregate([
      { key: 'constructor', apiEndpoint: accts[0].apiEndpoint },
      { key: 'hasOwnProperty', apiEndpoint: accts[1].apiEndpoint }
    ]);
    const whole = await named.getEvents({ limit: 6 });
    const first = await named.getEvents({ limit: 3 });
    expect(Object.keys(first.cursor.sources)).to.deep.equal(['constructor', 'hasOwnProperty']);
    const second = await named.getEvents({ limit: 3 }, { cursor: JSON.parse(JSON.stringify(first.cursor)) });
    expect(first.events.concat(second.events)).to.deep.equal(whole.events);
  });

  it('[AGGF] concurrent next() on the iterator: every event once, in order, each page read once', async () => {
    const pairs = (p, offset) => {
      const out = [];
      for (let i = 0; i < 12; i++) out.push([100 - 2 * i - offset, p + i]);
      return out;
    };
    const accts = [
      account('a', '/alice/', 'ckaggtokenaaaaaaaaaaaaaaa1', pairs('a', 0)),
      account('b', '/bob/', 'ckaggtokenbbbbbbbbbbbbbbb2', pairs('b', 1))
    ];
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    const whole = await aggregate.getEvents({ fromTime: 0, toTime: 200 }, { pageSize: 2 });
    expect(whole.events).to.have.length(24);
    requests.length = 0;
    const iter = aggregate.eventsIterator({ fromTime: 0, toTime: 200 }, { pageSize: 2 });
    const seq = [];
    for (;;) {
      const results = await Promise.all([iter.next(), iter.next(), iter.next()]);
      for (const r of results) if (!r.done) seq.push(r.value);
      if (results.some((r) => r.done)) break;
    }
    expect(seq).to.deep.equal(whole.events);
    const pages = eventsGets().map((r) => r.url + ' ' + r.calls[0].params.skip);
    expect(new Set(pages).size).to.equal(pages.length);
  });

  it('[AGGG] after a stop, no queued source is read: throw mode and caller abort, more sources than the cap', async () => {
    const make = () => {
      const list = [];
      for (let i = 0; i < 10; i++) list.push(account('s' + i, '/u' + i + '/', 'ckaggtokenstop0000000000' + i, [[i, 'e' + i]], { delay: 10 }));
      return list;
    };
    const counted = (list) => {
      const counter = { calls: 0 };
      counter.sources = list.map((a) => {
        const c = new pryv.Connection(a.apiEndpoint);
        const apiOne = c.apiOne;
        c.apiOne = function (...args) {
          counter.calls++;
          return apiOne.apply(this, args);
        };
        return c;
      });
      return counter;
    };
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    let accts = make();
    accts[0].mode = 'auth';
    accts[0].delay = 1;
    stubFetch(accts);
    let counter = counted(accts);
    const e = await caught(new Aggregate(counter.sources, { concurrency: 2, onError: 'throw' }).getEvents({ limit: 10 }));
    expect(classifyError(e).kind).to.equal('auth');
    await pause(60);
    expect(counter.calls).to.equal(2);

    accts = make();
    for (const a of accts) a.mode = 'hang';
    stubFetch(accts);
    counter = counted(accts);
    const controller = new AbortController();
    setTimeout(() => controller.abort(new Error('gone')), 20);
    const e2 = await caught(new Aggregate(counter.sources, { concurrency: 2 }).getEvents({ limit: 10 }, { signal: controller.signal }));
    expect(e2.message).to.equal('gone');
    await pause(40);
    expect(counter.calls).to.equal(2);
  });

  it('[AGGH] a cursor past the paging limit: kind paging-limit, no request for that source; the limit itself is sent', async () => {
    const accts = three();
    stubFetch(accts);
    const aggregate = new Aggregate(accts.map((a) => a.apiEndpoint));
    const cursor = {
      v: 1,
      sortAscending: false,
      sources: {
        [accts[0].endpoint]: { skip: 100001, exhausted: false },
        [accts[1].endpoint]: { skip: 100000, exhausted: false }
      }
    };
    const res = await aggregate.getEvents({ limit: 5 }, { cursor });
    expect(ids(res)).to.deep.equal(['c:c1', 'c:c2', 'c:c3', 'c:c4']);
    expect(res.errors).to.have.length(1);
    expect(res.errors[0]).to.include({ source: accts[0].endpoint, kind: 'paging-limit' });
    expect(res.errors[0]).to.not.have.property('id');
    expect(requests.filter((r) => r.url === accts[0].endpoint)).to.have.length(0);
    expect(requests.filter((r) => r.url === accts[1].endpoint).map((r) => r.calls[0].params.skip)).to.deep.equal([100000]);
    expect(res.cursor.sources[accts[0].endpoint]).to.deep.equal({ skip: 100001, exhausted: false });
  });

  it('[AGGI] getStreams with onError throw and with the caller\'s abort; an abort during an iteration', async () => {
    let accts = three();
    accts[1].mode = 'auth';
    stubFetch(accts);
    const e = await caught(new Aggregate(accts.map((a) => a.apiEndpoint), { onError: 'throw' }).getStreams());
    expect(e.source).to.equal(accts[1].endpoint);
    expect(classifyError(e).kind).to.equal('auth');

    accts = three();
    accts[2].mode = 'hang';
    stubFetch(accts);
    const controller = new AbortController();
    const reason = new Error('stop streams');
    setTimeout(() => controller.abort(reason), 20);
    expect(await caught(new Aggregate(accts.map((a) => a.apiEndpoint)).getStreams({}, { signal: controller.signal }))).to.equal(reason);

    accts = three();
    stubFetch(accts);
    const iterController = new AbortController();
    const iterReason = new Error('stop iteration');
    const iter = new Aggregate(accts.map((a) => a.apiEndpoint)).eventsIterator({ fromTime: 0, toTime: 100 }, { pageSize: 1, signal: iterController.signal });
    expect((await iter.next()).done).to.equal(false);
    iterController.abort(iterReason);
    const before = requests.length;
    expect(await caught(iter.next())).to.equal(iterReason);
    expect((await iter.next()).done).to.equal(true);
    expect(requests.length).to.equal(before);
  });
});
