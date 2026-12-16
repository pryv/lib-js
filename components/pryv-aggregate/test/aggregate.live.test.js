/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, before, after, expect, pryv */

const { Aggregate } = require('../src');

/**
 * [AGLX] Live run against a platform (manual, not in CI).
 *
 * `TEST_PRYVLIB_AGGREGATE_ENDPOINTS`: two API endpoints, comma separated, of
 * app accesses with `contribute` on the stream `agg-live` (created
 * beforehand) of two accounts, ideally on two cores of a path-style platform.
 * The endpoints are never printed. Events created here are deleted at the end.
 */
const ENDPOINTS = (process.env.TEST_PRYVLIB_AGGREGATE_ENDPOINTS || '').split(',').map((s) => s.trim()).filter((s) => s !== '');
const STREAM = 'agg-live';

(ENDPOINTS.length === 2 ? describe : describe.skip)('[AGLX] live: two accounts', function () {
  this.timeout(60000);
  let a;
  let b;
  let base;
  const created = [];

  before(async () => {
    a = new pryv.Connection(ENDPOINTS[0]);
    b = new pryv.Connection(ENDPOINTS[1]);
    base = Math.floor(Date.now() / 1000) - 3600;
    const run = Math.random().toString(36).slice(2, 8);
    // interleaved times, one equal time across the accounts (base + 10)
    const plan = [[a, 'A', [1, 3, 5, 7, 9, 10]], [b, 'B', [2, 4, 6, 8, 10, 11]]];
    for (const [conn, name, offsets] of plan) {
      const res = await conn.api(offsets.map((o) => ({
        method: 'events.create',
        params: { streamIds: [STREAM], type: 'note/txt', time: base + o, content: name + o + '-' + run }
      })));
      for (const r of res) {
        if (r.error) throw new Error('events.create failed: ' + r.error.id);
        created.push([conn, r.event.id]);
      }
    }
  });

  after(async () => {
    for (const [conn, id] of created) {
      await conn.api([{ method: 'events.delete', params: { id } }, { method: 'events.delete', params: { id } }]);
    }
  });

  const window = () => ({ streams: [STREAM], fromTime: base, toTime: base + 20 });
  const names = (events) => events.map(({ event }) => event.content.split('-')[0]);

  it('[AGL1] descending and ascending, limit 8: global time order, ties in source order', async () => {
    const aggregate = new Aggregate([a, b]);
    const desc = await aggregate.getEvents({ ...window(), limit: 8 });
    expect(desc.complete).to.equal(true);
    expect(names(desc.events)).to.deep.equal(['B11', 'A10', 'B10', 'A9', 'B8', 'A7', 'B6', 'A5']);
    expect(desc.events.map((e) => e.source)).to.deep.equal([b, a, b, a, b, a, b, a].map((c) => c.endpoint));
    const asc = await aggregate.getEvents({ ...window(), limit: 8, sortAscending: true });
    expect(names(asc.events)).to.deep.equal(['A1', 'B2', 'A3', 'B4', 'A5', 'B6', 'A7', 'B8']);
  });

  it('[AGL2] cursor paging to the end, and the iterator', async () => {
    const aggregate = new Aggregate([a, b]);
    const all = [];
    let cursor = null;
    let calls = 0;
    do {
      const res = await aggregate.getEvents({ ...window(), limit: 5 }, { cursor, pageSize: 2 });
      expect(res.complete).to.equal(true);
      all.push(...res.events);
      cursor = res.cursor;
      calls++;
    } while (cursor != null && calls < 10);
    expect(cursor).to.equal(null);
    const expected = ['B11', 'A10', 'B10', 'A9', 'B8', 'A7', 'B6', 'A5', 'B4', 'A3', 'B2', 'A1'];
    expect(names(all)).to.deep.equal(expected);
    const seq = [];
    for await (const item of aggregate.eventsIterator(window(), { pageSize: 3 })) seq.push(item);
    expect(names(seq)).to.deep.equal(expected);
  });

  it('[AGL3] a revoked access: auth error, the other account returned', async () => {
    const access = await a.apiOne('accesses.create', {
      name: 'agg-live-revoked-' + Math.random().toString(36).slice(2, 8),
      type: 'shared',
      permissions: [{ streamId: STREAM, level: 'read' }]
    }, 'access');
    const revoked = pryv.utils.buildAPIEndpoint({ token: access.token, endpoint: a.endpoint });
    await a.apiOne('accesses.delete', { id: access.id });
    const res = await new Aggregate([revoked, b]).getEvents({ ...window(), limit: 3 });
    expect(names(res.events)).to.deep.equal(['B11', 'B10', 'B8']);
    expect(res.complete).to.equal(false);
    expect(res.errors.map((e) => [e.source, e.kind, e.id])).to.deep.equal([[a.endpoint, 'auth', 'invalid-access-token']]);
    expect(JSON.stringify(res) + res.errors[0].message).to.not.include(access.token);
  });

  it('[AGL4] the account of core B reached on core A: wrong-core, not followed', async function () {
    const hostA = new URL(a.endpoint);
    const urlB = new URL(b.endpoint);
    if (hostA.origin === urlB.origin) this.skip();
    const wrong = pryv.utils.buildAPIEndpoint({ token: b.token, endpoint: hostA.origin + urlB.pathname });
    const res = await new Aggregate([a, wrong]).getEvents({ ...window(), limit: 3 });
    expect(names(res.events)).to.deep.equal(['A10', 'A9', 'A7']);
    expect(res.errors).to.have.length(1);
    expect(res.errors[0]).to.include({ kind: 'wrong-core', id: 'wrong-core', status: 421 });
    expect(res.errors[0].source).to.equal(hostA.origin + urlB.pathname);
    expect(res.errors[0].error.response.body.error.coreUrl).to.be.a('string');
  });
});
