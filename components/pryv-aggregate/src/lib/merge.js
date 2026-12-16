/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */

/**
 * Lazy k-way merge of time-ordered pages read from several sources.
 *
 * Each source gives `fetchPage(skip, limit)`: a promise of at most `limit` of
 * its events from position `skip`, in its own order (the API's `time`, then
 * id). A source is asked for its next page only when its buffer is empty and
 * it is not exhausted, and nothing is given out while such a source waits: its
 * next event could come before every other head. So at most one page per
 * source is held, and a source is asked again only after a page of its events
 * was given out.
 *
 * Order: `time` (ascending or descending); equal times go by the source's
 * index in the list; within a source, the order of its pages is kept.
 *
 * An event whose id the source gave in one of its last two pages (a page
 * shifted by new events, by less than a page) is dropped. Only those ids are
 * kept, so memory stays bounded by the page size.
 *
 * No `pryv` import: this runs on plain page functions.
 */

/** Largest `skip` the API accepts for `events.get`. */
const MAX_SKIP = 100000;

/** A source would need a `skip` above what the API accepts. */
class PagingLimitError extends Error {
  /** @param {number} maxSkip */
  constructor (maxSkip) {
    super(`paging limit: this source cannot be read past ${maxSkip} events in one query`);
    this.name = 'PagingLimitError';
    this.id = 'paging-limit';
  }
}

/**
 * @typedef {Object} MergeSource
 * @property {(skip: number, limit: number) => Promise<Array<{ id?: string, time: number }>>} fetchPage
 * @property {number} [skip=0] - position to start from (a cursor's)
 * @property {boolean} [exhausted=false] - nothing more to read (a cursor's)
 */

/**
 * @param {Object} opts
 * @param {MergeSource[]} opts.sources
 * @param {number|null} opts.limit - items to give out at most; null: all
 * @param {number} opts.pageSize - positive integer, the `limit` of each page request
 * @param {boolean} opts.sortAscending
 * @param {(index: number, error: any) => void} opts.onError - a source failed and leaves the
 *   merge; throw from it to stop the merge (the error rejects `next()`)
 * @param {(fns: Array<() => Promise<void>>) => Promise<any>} [opts.runAll] - runs the page
 *   requests of one round (e.g. through a pool); default: all at once
 * @param {number} [opts.maxSkip=100000]
 */
function createMerge (opts) {
  const { limit, pageSize, sortAscending, onError } = opts;
  const maxSkip = opts.maxSkip ?? MAX_SKIP;
  const runAll = opts.runAll || ((fns) => Promise.all(fns.map((fn) => fn())));
  const states = opts.sources.map((s, index) => ({
    index,
    fetchPage: s.fetchPage,
    /** @type {Array<{ event: any, pos: number }>} events read, not given out; `pos` = server position + 1 */
    buffer: [],
    /** next server position to read */
    fetched: s.skip || 0,
    /** server position after the last event given out */
    position: s.skip || 0,
    exhausted: s.exhausted === true,
    failed: false,
    /** ids of the last two pages read: a page shifted by less than a page repeats only those */
    seenBefore: new Set(),
    seenLast: new Set()
  }));
  let given = 0;
  let closed = false;
  /** @type {Promise<unknown>} the end of the last `next()`: calls run one after the other */
  let tail = Promise.resolve();
  const stats = { pageRequests: 0, maxBuffered: 0 };

  async function refill (s) {
    if (closed) return;
    try {
      const skip = s.fetched;
      if (skip > maxSkip) throw new PagingLimitError(maxSkip);
      const pending = s.fetchPage(skip, pageSize);
      stats.pageRequests++;
      const page = await pending;
      if (!Array.isArray(page)) throw new Error('events.get answered without an events array');
      if (closed) return;
      s.fetched += page.length;
      if (page.length < pageSize) s.exhausted = true;
      const seen = new Set();
      for (let i = 0; i < page.length; i++) {
        const event = page[i];
        const id = event?.id;
        if (id != null) {
          if (seen.has(id) || s.seenLast.has(id) || s.seenBefore.has(id)) continue;
          seen.add(id);
        }
        s.buffer.push({ event, pos: skip + i + 1 });
      }
      s.seenBefore = s.seenLast;
      s.seenLast = seen;
      const buffered = states.reduce((n, st) => n + st.buffer.length, 0);
      if (buffered > stats.maxBuffered) stats.maxBuffered = buffered;
    } catch (err) {
      if (closed) return;
      s.failed = true;
      s.buffer = [];
      onError(s.index, err);
    }
  }

  /** `a`'s head comes before `b`'s (`a` has the lower index when times are equal). */
  function before (a, b) {
    const ta = a.buffer[0].event.time;
    const tb = b.buffer[0].event.time;
    if (ta === tb) return a.index < b.index;
    return sortAscending ? ta < tb : ta > tb;
  }

  /**
   * The next item in the merged order, or null when done. Calls made before
   * the previous one settled wait for it: two calls never read the same page.
   * @returns {Promise<{ index: number, event: any }|null>}
   */
  function next () {
    const result = tail.then(step, step);
    tail = result.catch(() => {});
    return result;
  }

  async function step () {
    for (;;) {
      if (closed || (limit != null && given >= limit)) return null;
      const waiting = states.filter((s) => !s.failed && !s.exhausted && s.buffer.length === 0);
      if (waiting.length > 0) {
        await runAll(waiting.map((s) => () => refill(s)));
        continue;
      }
      let best = null;
      for (const s of states) {
        if (s.failed || s.buffer.length === 0) continue;
        if (best == null || before(s, best)) best = s;
      }
      if (best == null) return null;
      const { event, pos } = best.buffer.shift();
      best.position = pos;
      given++;
      return { index: best.index, event };
    }
  }

  /**
   * Per source: the position after the last event given out, and whether it
   * has nothing more to give. A failed source keeps its position.
   * @returns {Array<{ skip: number, exhausted: boolean }>}
   */
  function positions () {
    return states.map((s) => ({
      skip: s.position,
      exhausted: !s.failed && s.exhausted && s.buffer.length === 0
    }));
  }

  /** Stop: `next()` gives nothing more and pages still arriving are ignored. */
  function close () {
    closed = true;
  }

  return { next, positions, close, stats };
}

module.exports = { createMerge, PagingLimitError, MAX_SKIP };
