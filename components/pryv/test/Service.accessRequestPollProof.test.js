/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, before, after, beforeEach, expect, pryv */

const http = require('http');
const nodeCrypto = require('crypto');
const pollProof = require('../src/lib/pollProof');
const pollUrls = require('../src/lib/pollUrls');
const handoff = require('../src/lib/handoff');
const AuthController = require('../src/Auth/AuthController');
const AuthStates = require('../src/Auth/AuthStates');

/**
 * [APPX] Poll proof of an access request (RFC 7636 S256).
 *
 * The app sends `pollChallenge` = base64url(SHA-256(verifier)) with the
 * request; when the core echoes `pollChallengeMethod: 'S256'` it keeps the
 * verifier and shows it in the `Pryv-Poll-Verifier` header on every poll. The
 * core then delivers an accepted request's credentials only to a poll that
 * shows the verifier (a poll without it gets `{ status, pollChallengeMethod }`,
 * a wrong one 401 `invalid-poll-verifier`). An older core drops the field,
 * echoes nothing, and is polled as before (no header).
 *
 * Node only: a local mock core that implements that contract, with its own
 * (node:crypto) SHA-256, so the checks hold across two implementations.
 * Observed: the bodies posted, the headers of every poll, the states.
 */
describe('[APPX] access-request poll proof', function () {
  this.timeout(10000);

  // RFC 7636 appendix B: base64url of the 32 octets listed there
  const RFC_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const RFC_CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

  let server, base;
  const sockets = new Set();
  /** what the mock core saw and how it behaves */
  let core;

  function sha256b64url (s) {
    return nodeCrypto.createHash('sha256').update(s, 'ascii').digest('base64url');
  }

  function resetCore (opts = {}) {
    core = {
      echo: opts.echo !== false, // false: an older core (drops the challenge)
      acceptAfter: opts.acceptAfter ?? 1, // polls answered NEED_SIGNIN before ACCEPTED
      handoff: opts.handoff === true,
      posts: [],
      polls: [], // { key, url, verifier }
      retrieves: 0,
      requests: new Map(), // key -> { challenge, polls }
      n: 0
    };
  }

  function json (res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  }

  function serviceInfo () {
    return { name: 'Mock', api: base + '/{username}/', access: base + '/access/', register: base + '/reg/' };
  }

  function handle (req, res, raw) {
    const path = req.url.split('?')[0];
    if (path === '/service/info') return json(res, 200, serviceInfo());
    if (req.method === 'POST' && path === '/access/') {
      const body = JSON.parse(raw);
      core.posts.push(body);
      const key = 'ppk' + (++core.n) + 'x'.repeat(20);
      const stored = core.echo && typeof body.pollChallenge === 'string';
      core.requests.set(key, { challenge: stored ? body.pollChallenge : null, polls: 0 });
      const answer = { status: 'NEED_SIGNIN', key, poll: base + '/access/' + key, poll_rate_ms: 5, authUrl: 'https://ui.test.local/auth?key=' + key };
      if (stored) answer.pollChallengeMethod = 'S256';
      return json(res, 201, answer);
    }
    if (req.method === 'GET' && path.startsWith('/access/')) {
      const key = path.slice('/access/'.length);
      const verifier = req.headers['pryv-poll-verifier'];
      core.polls.push({ key, url: req.url, verifier });
      const r = core.requests.get(key);
      if (r == null) return json(res, 400, { error: { id: 'unknown-access-key', message: 'Unknown key' } });
      if (r.challenge != null && verifier != null && sha256b64url(verifier) !== r.challenge) {
        return json(res, 401, { error: { id: 'invalid-poll-verifier', message: 'The poll verifier does not match this access request.' } });
      }
      if (r.polls++ < core.acceptAfter) return json(res, 201, { status: 'NEED_SIGNIN', key, poll: base + '/access/' + key, poll_rate_ms: 5 });
      if (r.challenge != null && verifier == null) return json(res, 200, { status: 'ACCEPTED', pollChallengeMethod: 'S256' });
      if (core.handoff) {
        return json(res, 200, { status: 'ACCEPTED', username: 'alice', apiEndpoint: base + '/alice/', handoff: { type: 'shared-secret', key: 'evt1.' + key } });
      }
      const token = 'tok-' + key;
      return json(res, 200, { status: 'ACCEPTED', username: 'alice', token, apiEndpoint: base.replace('://', '://' + token + '@') + '/alice/' });
    }
    if (req.method === 'POST' && path === '/alice/shared-secrets/retrieve') {
      core.retrieves++;
      return json(res, 200, { secret: { username: 'alice', token: 'tok-handoff', apiEndpoint: base + '/alice/' } });
    }
    json(res, 404, { error: { id: 'unknown-resource' } });
  }

  before((done) => {
    server = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => handle(req, res, raw));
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

  beforeEach(() => {
    resetCore();
    pollUrls.clear();
    handoff.cacheClear();
  });

  async function service () {
    const s = new pryv.Service(base + '/service/info');
    await s.info();
    return s;
  }

  const REQUEST = { requestingAppId: 'pp-app', requestedPermissions: [{ streamId: 'diary', level: 'read', defaultName: 'Diary' }] };

  async function rejection (promise) {
    try {
      await promise;
    } catch (e) {
      return e;
    }
    throw new Error('expected a rejection');
  }

  describe('[APPP] the proof', function () {
    it('[APP1] the challenge of the RFC 7636 appendix B verifier is the RFC value', async () => {
      expect(await pollProof.challengeOf(RFC_VERIFIER)).to.equal(RFC_CHALLENGE);
    });

    it('[APP2] a fresh proof: 43 base64url characters of 32 random bytes, its challenge, never twice the same', async () => {
      const a = await pollProof.createPollProof();
      const b = await pollProof.createPollProof();
      expect(a.verifier).to.match(/^[A-Za-z0-9_-]{43}$/);
      expect(a.challenge).to.match(/^[A-Za-z0-9_-]{43}$/);
      expect(a.challenge).to.equal(sha256b64url(a.verifier));
      expect(b.verifier).to.not.equal(a.verifier);
      expect(pollProof.verifierHeader(a.verifier)).to.deep.equal({ 'Pryv-Poll-Verifier': a.verifier });
      expect(pollProof.verifierHeader(undefined)).to.deep.equal({});
      expect(pollProof.verifierHeader('')).to.deep.equal({});
    });

    it('[APP3] no Web Crypto (a page not on https): no proof, nothing sent', async () => {
      const desc = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
      Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
      try {
        expect(await pollProof.createPollProof()).to.equal(null);
      } finally {
        Object.defineProperty(globalThis, 'crypto', desc);
      }
    });

    it('[APP13] a digest that fails: no proof (the request goes without one), challengeOf still throws', async () => {
      const subtle = globalThis.crypto.subtle;
      subtle.digest = () => Promise.reject(new Error('digest unavailable'));
      let proof, direct, env;
      try {
        proof = await pollProof.createPollProof();
        direct = await rejection(pollProof.challengeOf(RFC_VERIFIER));
        env = await (await service()).startAccessRequest(REQUEST, { pollProof: true });
      } finally {
        delete subtle.digest;
      }
      expect(proof).to.equal(null);
      expect(direct.message).to.equal('digest unavailable');
      expect(core.posts[0]).to.deep.equal(REQUEST);
      expect(env).to.not.have.property('pollVerifier');
      // restored
      expect(await pollProof.challengeOf(RFC_VERIFIER)).to.equal(RFC_CHALLENGE);
    });
  });

  describe('[APPS] Service.startAccessRequest / pollAccessRequest / connectFromKey', function () {
    it('[APP4] without options.pollProof the request and its polls are unchanged', async () => {
      const s = await service();
      const env = await s.startAccessRequest(REQUEST);
      expect(core.posts[0]).to.deep.equal(REQUEST);
      expect(env).to.not.have.property('pollVerifier');
      expect(env).to.not.have.property('pollChallengeMethod');
      expect((await s.pollAccessRequest(env.key)).status).to.equal('NEED_SIGNIN');
      const conn = await s.connectFromKey(env.key);
      expect(conn.token).to.equal('tok-' + env.key);
      expect(core.polls.map((p) => p.verifier)).to.deep.equal([undefined, undefined]);
    });

    it('[APP5] options.pollProof: the challenge is posted, the verifier returned and shown on the polls of this process', async () => {
      const s = await service();
      // `pollProof` of the browser flows is a lib-js setting: never posted
      const env = await s.startAccessRequest(Object.assign({ pollProof: 'none' }, REQUEST), { pollProof: true });
      expect(core.posts[0]).to.not.have.property('pollProof');
      expect(core.posts[0].pollChallenge).to.equal(sha256b64url(env.pollVerifier));
      expect(env.pollChallengeMethod).to.equal('S256');
      expect(env.pollVerifier).to.match(/^[A-Za-z0-9_-]{43}$/);

      const pending = await s.pollAccessRequest(env.key);
      expect(pending.status).to.equal('NEED_SIGNIN');
      const conn = await s.connectFromKey(env.key);
      expect(conn.token).to.equal('tok-' + env.key);
      expect(core.polls.map((p) => p.verifier)).to.deep.equal([env.pollVerifier, env.pollVerifier]);
      // never in a URL
      for (const p of core.polls) expect(p.url).to.not.contain(env.pollVerifier);
    });

    it('[APP6] an older core (no echo): no verifier kept, no header on any poll, flow unchanged', async () => {
      resetCore({ echo: false });
      const s = await service();
      const env = await s.startAccessRequest(REQUEST, { pollProof: true });
      expect(core.posts[0].pollChallenge).to.match(/^[A-Za-z0-9_-]{43}$/);
      expect(env).to.not.have.property('pollVerifier');
      expect(env).to.not.have.property('pollChallengeMethod');
      expect(pollUrls.lookupVerifier(env.key)).to.equal(null);
      expect((await s.pollAccessRequest(env.key)).status).to.equal('NEED_SIGNIN');
      const conn = await s.connectFromKey(env.key);
      expect(conn.token).to.equal('tok-' + env.key);
      expect(core.polls.map((p) => p.verifier)).to.deep.equal([undefined, undefined]);
    });

    it('[APP7] another process: poll-verifier-required without the verifier, a Connection with options.pollVerifier', async () => {
      resetCore({ acceptAfter: 0 });
      const s = await service();
      const env = await s.startAccessRequest(REQUEST, { pollProof: true });
      pollUrls.clear(); // what another process knows: the key only

      const e = await rejection(s.connectFromKey(env.key));
      expect(e).to.be.instanceof(pryv.PryvError);
      expect(e.id).to.equal('poll-verifier-required');
      expect(e.id).to.equal(pryv.ERRORS.POLL_VERIFIER_REQUIRED);
      expect(core.polls[0].verifier).to.equal(undefined);

      const conn = await pryv.connectFromKey(env.key, base + '/service/info', undefined, { pollVerifier: env.pollVerifier });
      expect(conn.token).to.equal('tok-' + env.key);
      expect(core.polls[1].verifier).to.equal(env.pollVerifier);
    });

    it('[APP8] a wrong verifier: PryvError invalid-poll-verifier (401), the request still collectable', async () => {
      resetCore({ acceptAfter: 0 });
      const s = await service();
      const env = await s.startAccessRequest(REQUEST, { pollProof: true });
      const e = await rejection(s.pollAccessRequest(env.key, { pollVerifier: RFC_VERIFIER }));
      expect(e).to.be.instanceof(pryv.PryvError);
      expect(e.id).to.equal(pryv.ERRORS.INVALID_POLL_VERIFIER);
      expect(e.status).to.equal(401);
      const body = await s.pollAccessRequest(env.key);
      expect(body.token).to.equal('tok-' + env.key);
    });

    it('[APP9] polling by the full poll URL finds the verifier kept for it', async () => {
      resetCore({ acceptAfter: 0 });
      const s = await service();
      const env = await s.startAccessRequest(REQUEST, { pollProof: true });
      const body = await s.pollAccessRequest(env.poll);
      expect(body.apiEndpoint).to.contain('tok-' + env.key);
      expect(core.polls[0].verifier).to.equal(env.pollVerifier);
    });

    it('[APP10] hand-off delivery: the one-time key only through a verified poll, redeemed once, cached', async () => {
      resetCore({ acceptAfter: 0, handoff: true });
      const s = await service();
      const env = await s.startAccessRequest(REQUEST, { pollProof: true });
      const c1 = await s.connectFromKey(env.key);
      const c2 = await pryv.connectFromKey(env.key, base + '/service/info');
      expect(c1.token).to.equal('tok-handoff');
      expect(c2.token).to.equal('tok-handoff');
      expect(core.retrieves).to.equal(1);
      expect(core.polls).to.have.length(1);
      expect(core.polls[0].verifier).to.equal(env.pollVerifier);

      // another process, no verifier: no hand-off key reaches it
      const other = await s.startAccessRequest(REQUEST, { pollProof: true });
      pollUrls.clear();
      const e = await rejection(s.connectFromKey(other.key));
      expect(e.id).to.equal('poll-verifier-required');
      expect(core.retrieves).to.equal(1);
    });

    it('[APP11] a caller\'s own pollChallenge is posted as given and no verifier is made', async () => {
      const s = await service();
      const env = await s.startAccessRequest(Object.assign({ pollChallenge: RFC_CHALLENGE }, REQUEST), { pollProof: true });
      expect(core.posts[0].pollChallenge).to.equal(RFC_CHALLENGE);
      expect(env.pollChallengeMethod).to.equal('S256');
      expect(env).to.not.have.property('pollVerifier');
      const body = await s.pollAccessRequest(env.key, { pollVerifier: RFC_VERIFIER });
      expect(body.status).to.equal('NEED_SIGNIN');
      expect(core.polls[0].verifier).to.equal(RFC_VERIFIER);
    });

    it('[APP12] the verifier goes only to the server-issued poll URL: another URL carrying the key is refused, nothing sent', async () => {
      resetCore({ acceptAfter: 0 });
      const s = await service();
      const env = await s.startAccessRequest(REQUEST, { pollProof: true });
      // as read from a crafted return address: same key, another URL
      const crafted = base + '/access/' + env.key + '?via=crafted';
      for (const options of [undefined, { pollVerifier: env.pollVerifier }]) {
        const e = await rejection(s.pollAccessRequest(crafted, options));
        expect(e).to.be.instanceof(pryv.PryvError);
        expect(e.id).to.equal(pryv.ERRORS.POLL_URL_MISMATCH);
      }
      expect(core.polls).to.have.length(0);
      // the server-issued URL and the key still collect it, with the verifier
      expect((await s.pollAccessRequest(env.poll)).token).to.equal('tok-' + env.key);
      expect((await s.pollAccessRequest(env.key)).token).to.equal('tok-' + env.key);
      expect(core.polls.map((p) => [p.url, p.verifier])).to.deep.equal([
        ['/access/' + env.key, env.pollVerifier], ['/access/' + env.key, env.pollVerifier]
      ]);
      // no verifier in play (no proof): any URL is polled as before
      const plain = await s.startAccessRequest(REQUEST);
      expect((await s.pollAccessRequest(base + '/access/' + plain.key + '?via=other')).token).to.equal('tok-' + plain.key);
      expect(core.polls[2].verifier).to.equal(undefined);
    });
  });

  describe('[APPC] sign-in button flow (AuthController, popup)', function () {
    /** A controller past init(), on the mock core; `internal` sees the full states. */
    function makeAuth (authRequest) {
      const info = serviceInfo();
      const external = [];
      const internal = [];
      const auth = new AuthController({
        onStateChange: (s) => external.push(s),
        authRequest: Object.assign({ requestingAppId: 'pp-app', requestedPermissions: [], credentialHandoff: 'inline' }, authRequest)
      }, { infoSync: () => info });
      auth.stateChangeListeners.push((s) => internal.push(JSON.parse(JSON.stringify(s))));
      auth.serviceInfo = info;
      auth.state = { status: AuthStates.INITIALIZED, serviceInfo: info };
      return { auth, external, internal };
    }

    /** The verifier the controller showed: the header of its polls. */
    function shownVerifier () {
      const shown = [...new Set(core.polls.map((p) => p.verifier))];
      expect(shown).to.have.length(1);
      return shown[0];
    }

    it('[APC1] on by default: challenge posted, verifier shown on every poll after the echo, signed in', async () => {
      resetCore({ acceptAfter: 2 });
      const { auth, external, internal } = makeAuth();
      await auth.startAuthRequest();
      for (let i = 0; i < 100 && auth.state.status === AuthStates.NEED_SIGNIN; i++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(auth.state.status).to.equal(AuthStates.AUTHORIZED);
      expect(auth.state.apiEndpoint).to.contain('tok-');
      expect(core.posts[0]).to.not.have.property('pollProof');
      expect(core.polls).to.have.length(3);
      const verifier = shownVerifier();
      expect(verifier).to.match(/^[A-Za-z0-9_-]{43}$/);
      expect(sha256b64url(verifier)).to.equal(core.posts[0].pollChallenge);
      // in no state any listener received (the cookie is written from them), nor in a URL
      const everything = JSON.stringify([external, internal, auth.state, auth.settings]);
      expect(everything).to.not.contain(verifier);
      for (const p of core.polls) expect(p.url).to.not.contain(verifier);
      // in-page connectFromKey(key) finds it
      expect(pollUrls.lookupVerifier(auth._authFlowKey)).to.equal(verifier);
      // the app's settings are left untouched
      expect(auth.settings.authRequest).to.not.have.property('pollChallenge');
    });

    it('[APC2] pollProof: \'none\' sends no challenge and no header, and is never posted', async () => {
      const { auth } = makeAuth({ pollProof: 'none' });
      await auth.startAuthRequest();
      for (let i = 0; i < 100 && auth.state.status === AuthStates.NEED_SIGNIN; i++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(auth.state.status).to.equal(AuthStates.AUTHORIZED);
      expect(core.posts[0]).to.not.have.property('pollChallenge');
      expect(core.posts[0]).to.not.have.property('pollProof');
      expect(core.polls.map((p) => p.verifier)).to.deep.equal([undefined, undefined]);
    });

    it('[APC3] an older core (no echo): no header on any poll, the flow and its states as before', async () => {
      resetCore({ echo: false });
      const { auth, external } = makeAuth();
      await auth.startAuthRequest();
      for (let i = 0; i < 100 && auth.state.status === AuthStates.NEED_SIGNIN; i++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(core.posts[0].pollChallenge).to.match(/^[A-Za-z0-9_-]{43}$/);
      expect(core.polls.map((p) => p.verifier)).to.deep.equal([undefined, undefined]);
      expect(external.map((s) => s.status)).to.deep.equal(['INITIALIZED', 'NEED_SIGNIN', 'ACCEPTED']);
      expect(external[2]).to.deep.equal({ status: 'ACCEPTED', id: 'ACCEPTED', key: auth._authFlowKey });
      expect(external[1]).to.not.have.property('pollChallengeMethod');
    });

    it('[APC4] credentials withheld (no header shown): ERROR poll-verifier-required, never a credential-less sign-in', async () => {
      resetCore({ acceptAfter: 0 });
      const verifierHeader = pollProof.verifierHeader;
      pollProof.verifierHeader = () => ({});
      let seen;
      try {
        const made = makeAuth();
        await made.auth.startAuthRequest();
        seen = made;
      } finally {
        pollProof.verifierHeader = verifierHeader;
      }
      expect(seen.auth.state.status).to.equal(AuthStates.ERROR);
      expect(seen.auth.state.error.id).to.equal('poll-verifier-required');
      expect(seen.external.map((s) => s.status)).to.not.include('ACCEPTED');
    });

    it('[APC5] a wrong verifier (401) ends in ERROR with the core\'s invalid-poll-verifier', async () => {
      resetCore({ acceptAfter: 0 });
      const verifierHeader = pollProof.verifierHeader;
      pollProof.verifierHeader = () => ({ 'Pryv-Poll-Verifier': RFC_VERIFIER });
      let auth;
      try {
        ({ auth } = makeAuth());
        await auth.startAuthRequest();
      } finally {
        pollProof.verifierHeader = verifierHeader;
      }
      expect(auth.state.status).to.equal(AuthStates.ERROR);
      expect(auth.state.error.id).to.equal('invalid-poll-verifier');
    });

    it('[APC6] the verifier is dropped when the request is stopped; a new request has a new one', async () => {
      resetCore({ acceptAfter: 1000 });
      const { auth } = makeAuth();
      await auth.startAuthRequest();
      const key1 = auth.state.key;
      const v1 = auth._pollVerifierOf(key1);
      expect(v1).to.match(/^[A-Za-z0-9_-]{43}$/);
      expect(auth._pollVerifierOf('another-key')).to.equal(undefined);
      auth.stopAuthRequest('stopped');
      expect(auth._pollVerifierOf(key1)).to.equal(undefined);

      auth.state = { status: AuthStates.INITIALIZED, serviceInfo: auth.serviceInfo };
      await auth.startAuthRequest();
      const v2 = auth._pollVerifierOf(auth.state.key);
      expect(v2).to.match(/^[A-Za-z0-9_-]{43}$/);
      expect(v2).to.not.equal(v1);
      auth.stopAuthRequest('stopped');
    });

    it('[APC7] an invalid pollProof setting is refused', () => {
      expect(() => makeAuth({ pollProof: false })).to.throw('pollProof');
    });

    it('[APC8] an app-set pollChallenge is never posted (its verifier cannot be shown): the sign-in completes', async () => {
      const own = { pollChallenge: RFC_CHALLENGE, pollChallengeMethod: 'S256' };
      for (const setting of [{}, { pollProof: 'none' }]) {
        resetCore({ acceptAfter: 0 });
        const { auth } = makeAuth(Object.assign({}, own, setting));
        await auth.startAuthRequest();
        for (let i = 0; i < 100 && auth.state.status === AuthStates.NEED_SIGNIN; i++) {
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
        expect(auth.state.status).to.equal(AuthStates.AUTHORIZED);
        expect(core.posts[0].pollChallenge).to.not.equal(RFC_CHALLENGE);
        expect(core.posts[0]).to.not.have.property('pollChallengeMethod');
        if (setting.pollProof === 'none') {
          expect(core.posts[0]).to.not.have.property('pollChallenge');
          expect(core.polls[0].verifier).to.equal(undefined);
        } else {
          expect(core.posts[0].pollChallenge).to.equal(sha256b64url(shownVerifier()));
        }
        // the app's settings are left untouched
        expect(auth.settings.authRequest.pollChallenge).to.equal(RFC_CHALLENGE);
      }
    });
  });
});
