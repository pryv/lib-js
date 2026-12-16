/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, expect */

const { createMerge, PagingLimitError } = require('../src/lib/merge');

/**
 * [AGMX] The k-way merge on plain page functions (no server, no pryv).
 *
 * A fake source holds its events in the server's order (`time`, then id, in
 * the requested direction) and answers `fetchPage(skip, limit)` with a slice.
 */

/** Events of one source, `[time, id]` pairs, put in the server's order. */
function source (pairs, sortAscending, opts = {}) {
  const events = pairs.map(([time, id]) => ({ time, id }));
  events.sort((a, b) => {
    if (a.time !== b.time) return sortAscending ? a.time - b.time : b.time - a.time;
    return sortAscending ? (a.id < b.id ? -1 : 1) : (a.id < b.id ? 1 : -1);
  });
  const s = {
    events,
    requests: [],
    fetchPage: async (skip, limit) => {
      s.requests.push([skip, limit]);
      if (opts.delay) await new Promise((resolve) => setTimeout(resolve, opts.delay));
      if (opts.fail != null && s.requests.length === opts.fail) throw new Error('page failed');
      return s.events.slice(skip, skip + limit);
    }
  };
  return s;
}

/** The merge as specified: sort the union by time, then source index, then server position. */
function expected (sources, sortAscending, limit) {
  const all = [];
  sources.forEach((s, index) => s.events.forEach((event, pos) => all.push({ index, pos, event })));
  all.sort((a, b) => {
    if (a.event.time !== b.event.time) return sortAscending ? a.event.time - b.event.time : b.event.time - a.event.time;
    if (a.index !== b.index) return a.index - b.index;
    return a.pos - b.pos;
  });
  return all.slice(0, limit == null ? undefined : limit).map((x) => x.index + ':' + x.event.id);
}

async function drain (merge) {
  const out = [];
  for (let item = await merge.next(); item != null; item = await merge.next()) out.push(item.index + ':' + item.event.id);
  return out;
}

function mergeOf (sources, { limit = null, pageSize = 3, sortAscending = false, errors = [], maxSkip } = {}) {
  return createMerge({
    sources,
    limit,
    pageSize,
    sortAscending,
    maxSkip,
    onError: (index, err) => errors.push([index, err])
  });
}

describe('[AGMX] merge of time-ordered pages', function () {
  const interleaved = (asc) => [
    source([[10, 'a1'], [7, 'a2'], [4, 'a3'], [1, 'a4']], asc),
    source([[9, 'b1'], [8, 'b2'], [3, 'b3']], asc),
    source([[6, 'c1'], [5, 'c2'], [2, 'c3'], [0, 'c4'], [-1, 'c5']], asc)
  ];

  it('[AGM1] descending: the first L of the sorted union', async () => {
    const sources = interleaved(false);
    expect(await drain(mergeOf(sources, { limit: 7 }))).to.deep.equal(expected(sources, false, 7));
    expect(expected(sources, false, 3)).to.deep.equal(['0:a1', '1:b1', '1:b2']);
  });

  it('[AGM2] ascending, no limit: everything in order', async () => {
    const sources = interleaved(true);
    const out = await drain(mergeOf(sources, { sortAscending: true }));
    expect(out).to.deep.equal(expected(sources, true));
    expect(out).to.have.length(12);
  });

  it('[AGM3] equal times: source order, then the source\'s own order', async () => {
    const sources = [
      source([[5, 'x'], [5, 'y'], [1, 'z']], false),
      source([[5, 'p'], [6, 'q']], false),
      source([[5, 'm']], false)
    ];
    const out = await drain(mergeOf(sources, { pageSize: 1 }));
    // source 0 in the server's order for equal times (id descending): y then x
    expect(out).to.deep.equal(['1:q', '0:y', '0:x', '1:p', '2:m', '0:z']);
  });

  it('[AGM4] one source holds the first L: only it is asked again; at most N + floor(L / P) requests', async () => {
    const big = [];
    for (let i = 0; i < 40; i++) big.push([100 - i, 'a' + i]);
    const sources = [source(big, false), source([[50, 'b1'], [49, 'b2']], false), source([[48, 'c1']], false)];
    const L = 20;
    const P = 5;
    const out = await drain(mergeOf(sources, { limit: L, pageSize: P }));
    expect(out).to.deep.equal(expected(sources, false, L));
    expect(sources[1].requests).to.have.length(1);
    expect(sources[2].requests).to.have.length(1);
    const total = sources.reduce((n, s) => n + s.requests.length, 0);
    expect(total).to.be.at.most(sources.length + Math.floor(L / P));
    expect(sources[0].requests.map(([skip]) => skip)).to.deep.equal([0, 5, 10, 15]);
  });

  it('[AGM5] nothing is given out while a source with an empty buffer is still being read', async () => {
    const sources = [
      source([[5, 'a1'], [4, 'a2']], false),
      source([[9, 'slow']], false, { delay: 30 })
    ];
    const merge = mergeOf(sources);
    const first = await merge.next();
    expect(first.index + ':' + first.event.id).to.equal('1:slow');
  });

  it('[AGM6] buffered events never exceed N * P', async () => {
    const make = (prefix, n, step) => {
      const pairs = [];
      for (let i = 0; i < n; i++) pairs.push([1000 - i * step, prefix + i]);
      return source(pairs, false);
    };
    const sources = [make('a', 50, 1), make('b', 30, 3), make('c', 70, 2), make('d', 5, 7)];
    const P = 4;
    const merge = mergeOf(sources, { pageSize: P });
    const out = await drain(merge);
    expect(out).to.deep.equal(expected(sources, false));
    expect(merge.stats.maxBuffered).to.be.at.most(sources.length * P);
    expect(merge.stats.maxBuffered).to.be.above(0);
  });

  it('[AGM7] an event repeated by a shifted page is given once', async () => {
    const s = source([[10, 'e1'], [9, 'e2'], [8, 'e3'], [7, 'e4'], [6, 'e5']], false);
    const fetch = s.fetchPage;
    let calls = 0;
    s.fetchPage = async (skip, limit) => {
      // a new, most recent event arrives after the first page was read
      if (calls++ === 1) s.events.unshift({ time: 11, id: 'new' });
      return fetch(skip, limit);
    };
    const merge = mergeOf([s], { pageSize: 2 });
    const out = await drain(merge);
    expect(out).to.deep.equal(['0:e1', '0:e2', '0:e3', '0:e4', '0:e5']);
    // the cursor counts server positions, the repeated one included
    expect(merge.positions()).to.deep.equal([{ skip: 6, exhausted: true }]);
  });

  it('[AGM8] a source that would need a skip above the cap fails with paging-limit', async () => {
    const pairs = [];
    for (let i = 0; i < 10; i++) pairs.push([100 - i, 'e' + i]);
    const errors = [];
    const sources = [source(pairs, false), source([[1, 'other']], false)];
    const merge = mergeOf(sources, { pageSize: 2, maxSkip: 4, errors });
    const out = await drain(merge);
    expect(out).to.deep.equal(['0:e0', '0:e1', '0:e2', '0:e3', '0:e4', '0:e5', '1:other']);
    expect(errors).to.have.length(1);
    expect(errors[0][0]).to.equal(0);
    expect(errors[0][1]).to.be.instanceOf(PagingLimitError);
    expect(sources[0].requests.map(([skip]) => skip)).to.deep.equal([0, 2, 4]);
    expect(merge.positions()[0]).to.deep.equal({ skip: 6, exhausted: false });
  });

  it('[AGM9] random sources: always the sorted union with the tie rule', async () => {
    let seed = 42;
    const rand = (n) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let round = 0; round < 150; round++) {
      const asc = rand(2) === 0;
      const n = 1 + rand(6);
      const sources = [];
      for (let i = 0; i < n; i++) {
        const pairs = [];
        const size = rand(25);
        for (let j = 0; j < size; j++) pairs.push([rand(15), 's' + i + 'e' + j]);
        sources.push(source(pairs, asc));
      }
      const limit = rand(3) === 0 ? null : rand(40);
      const pageSize = 1 + rand(7);
      const merge = mergeOf(sources, { limit, pageSize, sortAscending: asc });
      const out = await drain(merge);
      expect(out, `round ${round}`).to.deep.equal(expected(sources, asc, limit));
      expect(merge.stats.maxBuffered, `round ${round}`).to.be.at.most(n * pageSize);
      if (limit != null) {
        const total = sources.reduce((k, s) => k + s.requests.length, 0);
        expect(total, `round ${round}`).to.be.at.most(n + Math.floor(limit / pageSize));
      }
    }
  });

  it('[AGMA] a source failing on a refill keeps what it gave; the others go on', async () => {
    const errors = [];
    const a = source([[10, 'a1'], [9, 'a2'], [3, 'a3'], [2, 'a4']], false, { fail: 2 });
    const b = source([[8, 'b1'], [1, 'b2']], false);
    const merge = mergeOf([a, b], { pageSize: 2, errors });
    expect(await drain(merge)).to.deep.equal(['0:a1', '0:a2', '1:b1', '1:b2']);
    expect(errors.map(([i]) => i)).to.deep.equal([0]);
    expect(merge.positions()).to.deep.equal([{ skip: 2, exhausted: false }, { skip: 2, exhausted: true }]);
  });

  it('[AGMC] concurrent next() calls queue: the sequential sequence, each page read once', async () => {
    const pairs = [];
    for (let i = 0; i < 9; i++) pairs.push([100 - i, 'e' + i]);
    const s = source(pairs, false);
    const merge = mergeOf([s], { pageSize: 2 });
    const out = [];
    for (;;) {
      const items = await Promise.all([merge.next(), merge.next(), merge.next()]);
      const got = items.filter((item) => item != null);
      for (const item of got) out.push(item.index + ':' + item.event.id);
      if (got.length < items.length) break;
    }
    expect(out).to.deep.equal(expected([s], false));
    expect(s.requests.map(([skip]) => skip)).to.deep.equal([0, 2, 4, 6, 8]);
  });

  it('[AGMB] a cursor position: starts there; an exhausted source is not asked', async () => {
    const a = source([[10, 'a1'], [9, 'a2'], [3, 'a3']], false);
    const b = source([[8, 'b1']], false);
    const merge = createMerge({
      sources: [{ fetchPage: a.fetchPage, skip: 2 }, { fetchPage: b.fetchPage, skip: 1, exhausted: true }],
      limit: null,
      pageSize: 5,
      sortAscending: false,
      onError: () => {}
    });
    expect((await drain(merge))).to.deep.equal(['0:a3']);
    expect(a.requests).to.deep.equal([[2, 5]]);
    expect(b.requests).to.have.length(0);
  });
});
