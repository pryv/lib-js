/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, afterEach, expect, pryv */

/**
 * [CWCX] A `Connection` on a core that does not hold the account.
 *
 * Such a core answers `421` `wrong-core` (with `coreUrl` when it knows the
 * home core) and no `meta`. The call rejects with a `PryvError` carrying the
 * id, the status and the answer; nothing is retried, no other host is called.
 * `fetch` is stubbed: no server.
 */

const A = 'https://core-a.cwc.test.local';
const B = 'https://core-b.cwc.test.local';
const TOKEN = 'ckcwctoken00000000000000001';

describe('[CWCX] Connection: 421 wrong-core answer', function () {
  let realFetch;
  let calls;

  function stubFetch (answer) {
    if (realFetch == null) realFetch = global.fetch;
    calls = [];
    global.fetch = async function (url, options) {
      calls.push((options?.method || 'GET') + ' ' + url);
      return { ok: answer.status >= 200 && answer.status < 300, status: answer.status, json: async () => answer.body };
    };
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

  const WRONG_CORE = {
    status: 421,
    body: { error: { id: 'wrong-core', message: 'User "alice" is hosted on a different core.', coreUrl: B + '/' } }
  };

  it('[CWC1] apiOne / api / post: a PryvError with id wrong-core, status 421 and the coreUrl, not followed', async () => {
    stubFetch(WRONG_CORE);
    const conn = new pryv.Connection('https://' + TOKEN + '@core-a.cwc.test.local/alice/');
    for (const call of [
      () => conn.apiOne('events.get', { limit: 1 }, 'events'),
      () => conn.api([{ method: 'streams.get', params: {} }]),
      () => conn.post('events', { streamIds: ['x'], type: 'note/txt', content: 'x' })
    ]) {
      const e = await caught(call());
      expect(e).to.be.instanceOf(pryv.PryvError);
      expect(e.id).to.equal(pryv.ERRORS.WRONG_CORE);
      expect(e.status).to.equal(421);
      expect(e.response.body.error.coreUrl).to.equal(B + '/');
      expect(e.message).to.not.include(TOKEN);
    }
    expect(calls).to.have.length(3);
    expect(calls.filter((c) => !c.startsWith('POST ' + A + '/alice/'))).to.have.length(0);
  });

  it('[CWC2] get / accessInfo: the same error', async () => {
    stubFetch(WRONG_CORE);
    const conn = new pryv.Connection('https://' + TOKEN + '@core-a.cwc.test.local/alice/');
    const e = await caught(conn.accessInfo());
    expect(e).to.be.instanceOf(pryv.PryvError);
    expect(e.id).to.equal('wrong-core');
    expect(e.status).to.equal(421);
    expect(calls).to.deep.equal(['GET ' + A + '/alice/access-info']);
  });

  it('[CWC4] getEventsStreamed and attachment uploads: the same error', async () => {
    if (realFetch == null) realFetch = global.fetch;
    calls = [];
    global.fetch = async function (url, options) {
      calls.push((options?.method || 'GET') + ' ' + url);
      return new Response(JSON.stringify(WRONG_CORE.body), { status: 421, headers: { 'Content-Type': 'application/json' } });
    };
    const conn = new pryv.Connection('https://' + TOKEN + '@core-a.cwc.test.local/alice/');
    let e = await caught(conn.getEventsStreamed({ limit: 1 }, () => {}));
    expect(e).to.be.instanceOf(pryv.PryvError);
    expect(e.id).to.equal('wrong-core');
    expect(e.status).to.equal(421);
    e = await caught(conn.createEventWithFileFromBuffer({ streamIds: ['x'], type: 'note/txt' }, Buffer.from('x'), 'x.txt'));
    expect(e).to.be.instanceOf(pryv.PryvError);
    expect(e.id).to.equal('wrong-core');
    expect(e.response.body.error.coreUrl).to.equal(B + '/');
    expect(calls.map((c) => c.split('?')[0])).to.deep.equal(['GET ' + A + '/alice/events', 'POST ' + A + '/alice/events']);
  });

  it('[CWC3] a 421 without the wrong-core id, or another status with it: unchanged (missing meta)', async () => {
    const conn = new pryv.Connection('https://' + TOKEN + '@core-a.cwc.test.local/alice/');
    stubFetch({ status: 421, body: { error: { id: 'something-else' } } });
    let e = await caught(conn.get('access-info'));
    expect(e).to.not.be.instanceOf(pryv.PryvError);
    expect(e.message).to.include('.meta');
    stubFetch({ status: 400, body: { error: { id: 'wrong-core' } } });
    e = await caught(conn.get('access-info'));
    expect(e).to.not.be.instanceOf(pryv.PryvError);
    expect(e.message).to.include('.meta');
  });
});
