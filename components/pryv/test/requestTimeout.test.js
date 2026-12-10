/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, before, after, expect, pryv */

const http = require('http');

/**
 * [RQTX] Request timeout and cancellation (`timeoutMs`, `signal`) on a
 * connection, per call, on a service and on a shared-secret retrieval.
 * Node only: a local server that never answers (`/hang/`), answers the
 * headers and then stalls the body (`/stall/`), answers after 200 ms
 * (`/slow/`) or at once (`/ok/`).
 */
describe('[RQTX] request timeout and cancellation', function () {
  this.timeout(10000);
  let server, base;
  const sockets = new Set();
  let requests = 0;
  let lastHeaders = null;

  function okBody (path) {
    const meta = { serverTime: Date.now() / 1000 };
    if (path.endsWith('/access-info')) return { meta, id: 'acc', user: { username: 'alice' } };
    if (path.endsWith('/service/info')) {
      return { meta, name: 'test', api: base + '/ok/{username}/', access: base + '/ok/access/', register: base + '/ok/reg/' };
    }
    return { meta, results: [{ ok: true }] };
  }

  before((done) => {
    server = http.createServer((req, res) => {
      requests++;
      const path = req.url.split('?')[0];
      req.resume();
      if (path.startsWith('/utf8/') || path.startsWith('/hdr/')) {
        lastHeaders = req.headers;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        // "café" with the two bytes of "é" in two chunks
        res.write(Buffer.concat([Buffer.from('{"events":[{"id":"e1","content":"caf'), Buffer.from([0xC3])]));
        setTimeout(() => {
          res.end(Buffer.concat([Buffer.from([0xA9]), Buffer.from('"}],"meta":{"serverTime":' + (Date.now() / 1000) + '}}')]));
        }, 30);
        return;
      }
      if (path.startsWith('/hang/')) return; // never answers
      if (path.startsWith('/stall/')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.write('{"events":[');
        return; // the body never ends
      }
      const answer = () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(okBody(path)));
      };
      if (path.startsWith('/slow/')) return setTimeout(answer, 200);
      answer();
    });
    server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
    server.listen(0, '127.0.0.1', () => {
      base = 'http://127.0.0.1:' + server.address().port;
      done();
    });
  });

  after((done) => {
    for (const s of sockets) s.destroy();
    server.close(done);
  });

  function conn (mode) {
    return new pryv.Connection('http://secrettoken@127.0.0.1:' + server.address().port + '/' + mode + '/');
  }

  async function rejection (promise) {
    try {
      await promise;
    } catch (e) {
      return e;
    }
    throw new Error('expected a rejection');
  }

  it('[RQT1] connection timeoutMs: a server that never answers rejects with a TimeoutError, no token in the message', async () => {
    const c = conn('hang');
    c.options.timeoutMs = 100;
    const start = Date.now();
    const err = await rejection(c.accessInfo());
    expect(Date.now() - start).to.be.below(2000);
    expect(err).to.be.instanceOf(pryv.TimeoutError);
    expect(err.name).to.equal('TimeoutError');
    expect(err.timeoutMs).to.equal(100);
    expect(err.message).to.contain('GET http://127.0.0.1:');
    expect(err.message).to.contain('/hang/access-info');
    expect(err.message).to.not.contain('secrettoken');
  });

  it('[RQT2] the timeout also cuts a body that stalls after the headers (api, getEventsStreamed)', async () => {
    const c = conn('stall');
    c.options.timeoutMs = 100;
    expect(await rejection(c.api([{ method: 'events.get', params: {} }]))).to.be.instanceOf(pryv.TimeoutError);
    const streamed = await rejection(c.getEventsStreamed({ limit: 1 }, () => {}));
    expect(streamed).to.be.instanceOf(pryv.TimeoutError);
    expect(streamed.message).to.contain('/stall/events');
  });

  it('[RQT3] a per-call signal cancels the call with the signal reason', async () => {
    const c = conn('hang');
    const controller = new AbortController();
    const reason = new Error('cancelled by the app');
    setTimeout(() => controller.abort(reason), 50);
    expect(await rejection(c.apiOne('events.get', {}, 'events', { signal: controller.signal }))).to.equal(reason);
    const c2 = conn('hang');
    const controller2 = new AbortController();
    setTimeout(() => controller2.abort(), 50);
    const err = await rejection(c2.get('events', null, { signal: controller2.signal }));
    expect(err.name).to.equal('AbortError');
  });

  it('[RQT4] the connection signal cancels pending calls; an already aborted signal sends no request', async () => {
    const c = conn('hang');
    const controller = new AbortController();
    c.options.signal = controller.signal;
    const pending = rejection(c.post('', []));
    setTimeout(() => controller.abort(new Error('stop')), 50);
    expect((await pending).message).to.equal('stop');
    const before = requests;
    expect((await rejection(c.accessInfo())).message).to.equal('stop');
    expect(requests).to.equal(before);
  });

  it('[RQT5] a call timeoutMs replaces the connection one; 0 turns it off for that call', async () => {
    const c = conn('slow');
    c.options.timeoutMs = 50;
    expect(await rejection(c.accessInfo())).to.be.instanceOf(pryv.TimeoutError);
    const info = await c.accessInfo(true, { timeoutMs: 0 });
    expect(info.user.username).to.equal('alice');
    const c2 = conn('slow');
    c2.options.timeoutMs = 5000;
    const err = await rejection(c2.accessInfo(false, { timeoutMs: 50 }));
    expect(err.timeoutMs).to.equal(50);
  });

  it('[RQT6] without options nothing changes: the call answers', async () => {
    const res = await conn('ok').api([{ method: 'events.get', params: {} }]);
    expect(res).to.deep.equal([{ ok: true }]);
    expect(conn('ok').options).to.include({ timeoutMs: 0, signal: null, chunkSize: 1000 });
  });

  it('[RQT7] a service applies its options; the service of a connection shares the connection options', async () => {
    const service = new pryv.Service(base + '/hang/service/info', undefined, { timeoutMs: 100 });
    expect(await rejection(service.info())).to.be.instanceOf(pryv.TimeoutError);
    const c = conn('hang');
    c.options.timeoutMs = 100;
    expect(c.service.options).to.equal(c.options);
    expect(await rejection(c.service.info())).to.be.instanceOf(pryv.TimeoutError);
    const ok = new pryv.Service(base + '/ok/service/info');
    expect((await ok.info()).name).to.equal('test');
  });

  it('[RQT8] shared-secret retrieval and attachments take timeoutMs / signal', async () => {
    const err = await rejection(pryv.SharedSecrets.retrieve(base + '/hang/', 'id.random', { timeoutMs: 100 }));
    expect(err).to.be.instanceOf(pryv.TimeoutError);
    const c = conn('hang');
    const upload = await rejection(c.createEventWithFileFromBuffer(
      { streamIds: ['s'], type: 'picture/attached' }, Buffer.from('x'), 'x.png', { timeoutMs: 100 }));
    expect(upload).to.be.instanceOf(pryv.TimeoutError);
    expect(upload.message).to.contain('POST');
  });

  it('[RQT9] an invalid timeoutMs is refused', async () => {
    const c = conn('ok');
    c.options.timeoutMs = -1;
    expect(await rejection(c.accessInfo())).to.be.instanceOf(TypeError);
  });

  it('[RQT10] a connection created with a service starts with its timeoutMs and signal; a null call timeoutMs keeps it', async () => {
    const controller = new AbortController();
    const service = new pryv.Service(base + '/ok/service/info', undefined, { timeoutMs: 100, signal: controller.signal });
    const c = new pryv.Connection('http://tok@127.0.0.1:' + server.address().port + '/hang/', service);
    expect(c.options.timeoutMs).to.equal(100);
    expect(c.options.signal).to.equal(controller.signal);
    expect(await rejection(c.accessInfo(false, { timeoutMs: null }))).to.be.instanceOf(pryv.TimeoutError);
  });

  it('[RQT11] a credential hand-off redemption takes the options; a timeout is not wrapped as a lost secret', async () => {
    const handoff = require('../src/lib/handoff');
    const body = { apiEndpoint: base + '/hang/', handoff: { type: 'shared-secret', key: 'id.random' } };
    const err = await rejection(handoff.resolveHandoff(body, null, { timeoutMs: 100 }));
    expect(err).to.be.instanceOf(pryv.TimeoutError);
  });

  it('[RQT12] streamed events: a character split between two chunks is decoded whole', async () => {
    const contents = [];
    const res = await conn('utf8').getEventsStreamed({ limit: 1 }, (e) => contents.push(e.content));
    expect(contents).to.deep.equal(['café']);
    expect(res.eventsCount).to.equal(1);
  });

  it('[RQT13] streamed events send the connection auth headers (a SignedConnection proof)', async () => {
    class ProofConnection extends pryv.Connection {
      async _authHeaders (method, url) {
        return { Authorization: 'DPoP ' + this.token, DPoP: method + ' ' + url };
      }
    }
    const c = new ProofConnection('http://tok@127.0.0.1:' + server.address().port + '/hdr/');
    await c.getEventsStreamed({ limit: 1 }, () => {});
    expect(lastHeaders.authorization).to.equal('DPoP tok');
    expect(lastHeaders.dpop).to.equal('GET http://127.0.0.1:' + server.address().port + '/hdr/events');
  });
});
