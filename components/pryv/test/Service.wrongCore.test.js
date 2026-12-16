/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, afterEach, expect, pryv */

/**
 * [WCRX] Multi-core platforms with a path-style API: the account's home core.
 *
 * The service info names core A (`https://core-a.../{username}/`); the account
 * lives on core B. The register answers `cores?username=` with the home core,
 * a core that does not hold the account answers 421 `wrong-core` with
 * `coreUrl`. `fetch` is stubbed: no server.
 */

const A = 'https://core-a.wcr.test.local';
const B = 'https://core-b.wcr.test.local';
const PATH_STYLE = {
  register: A + '/reg/',
  access: A + '/reg/access/',
  api: A + '/{username}/',
  name: 'Test multi-core'
};
const DNS_STYLE = {
  register: 'https://reg.wcr.test.local/',
  access: 'https://access.wcr.test.local/access/',
  api: 'https://{username}.wcr.test.local/',
  name: 'Test DNS'
};
const TOKEN = 'ckwcrtoken0000000000000001';

function wrongCore (coreUrl) {
  const error = { id: 'wrong-core', message: 'User "alice" is hosted on a different core.' };
  if (coreUrl !== undefined) error.coreUrl = coreUrl;
  return { status: 421, body: { error } };
}

describe('[WCRX] home core of an account on a path-style multi-core platform', function () {
  let realFetch;
  let calls;

  /**
   * `routes(method, url)` returns `{ status, body }` or null (404).
   * Every request is recorded in `calls` as `METHOD url`.
   */
  function stubFetch (serviceInfo, routes) {
    if (realFetch == null) realFetch = global.fetch;
    calls = [];
    global.fetch = async function (url, options) {
      const method = options?.method || 'GET';
      calls.push(method + ' ' + url);
      if (method === 'GET' && url.endsWith('/service/info')) {
        return { ok: true, status: 200, json: async () => serviceInfo };
      }
      const r = routes(method, String(url)) || { status: 404, body: { error: { id: 'unknown-resource' } } };
      return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body };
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

  const posts = (prefix) => calls.filter((c) => c.startsWith('POST ' + prefix));
  const coreLookups = () => calls.filter((c) => c.startsWith('GET ' + A + '/reg/cores?'));

  it('[WCR1] login asks the register first and goes to the home core directly', async () => {
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: B + '/' } } };
      if (method === 'POST' && url === B + '/alice/auth/login') return { status: 200, body: { token: TOKEN } };
      if (method === 'POST' && url.startsWith(A + '/alice/')) return wrongCore(B + '/');
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    const conn = await service.login('alice', 'pw', 'app-id');
    expect(conn.apiEndpoint).to.equal('https://' + TOKEN + '@core-b.wcr.test.local/alice/');
    expect(posts(A)).to.have.length(0);
    expect(posts(B)).to.have.length(1);
  });

  it('[WCR2] login retries a 421 once on its coreUrl when the register names that core', async () => {
    let lookups = 0;
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') {
        // first ask (before the login) fails, the second (after the 421) answers
        return ++lookups === 1 ? { status: 503, body: {} } : { status: 200, body: { core: { url: B + '/' } } };
      }
      if (method === 'POST' && url === A + '/alice/auth/login') return wrongCore(B);
      if (method === 'POST' && url === B + '/alice/auth/login') return { status: 200, body: { token: TOKEN } };
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    const conn = await service.login('alice', 'pw', 'app-id');
    expect(conn.apiEndpoint).to.equal('https://' + TOKEN + '@core-b.wcr.test.local/alice/');
    expect(posts(A)).to.have.length(1);
    expect(posts(B)).to.have.length(1);
    // the home core is kept: the next endpoint is built on it without asking
    expect(await service.apiEndpointFor('alice')).to.equal(B + '/alice/');
    expect(coreLookups()).to.have.length(2);
  });

  it('[WCR3] a coreUrl the register does not name as home is never sent credentials', async () => {
    const EVIL = 'https://evil.wcr.test.local';
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: A + '/' } } };
      if (method === 'POST' && url === A + '/alice/auth/login') return wrongCore(EVIL + '/');
      if (method === 'POST') return { status: 200, body: { token: TOKEN } };
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    const e = await caught(service.login('alice', 'pw', 'app-id'));
    expect(e).to.be.instanceOf(pryv.PryvError);
    expect(e.id).to.equal(pryv.ERRORS.WRONG_CORE);
    expect(e.status).to.equal(421);
    expect(calls.filter((c) => c.includes('evil'))).to.have.length(0);
    expect(posts(A)).to.have.length(1);
  });

  for (const [code, bad] of [
    ['WCR4A', '/alice/'],
    ['WCR4B', 'core-b.wcr.test.local'],
    ['WCR4C', 'ftp://core-b.wcr.test.local/'],
    ['WCR4D', 'javascript:alert(1)'],
    ['WCR4E', 'https://user:pass@core-b.wcr.test.local/'],
    ['WCR4F', B + '/?next=x'],
    ['WCR4G', undefined]
  ]) {
    it(`[${code}] an unusable coreUrl (${bad}) is not followed`, async () => {
      stubFetch(PATH_STYLE, (method, url) => {
        if (url === A + '/reg/cores?username=alice') return { status: 404, body: { error: { id: 'unknown-resource' } } };
        if (method === 'POST' && url === A + '/alice/auth/login') return wrongCore(bad);
        if (method === 'POST') return { status: 200, body: { token: TOKEN } };
        return null;
      });
      const service = new pryv.Service(A + '/reg/service/info');
      const e = await caught(service.login('alice', 'pw', 'app-id'));
      expect(e.id).to.equal('wrong-core');
      expect(calls.filter((c) => c.startsWith('POST'))).to.have.length(1);
    });
  }

  it('[WCR5] one retry at most: a second 421 is thrown', async () => {
    let lookups = 0;
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') {
        return ++lookups === 1 ? { status: 503, body: {} } : { status: 200, body: { core: { url: B + '/' } } };
      }
      if (method === 'POST' && url === A + '/alice/auth/login') return wrongCore(B + '/');
      if (method === 'POST' && url === B + '/alice/auth/login') return wrongCore(A + '/');
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    const e = await caught(service.login('alice', 'pw', 'app-id'));
    expect(e.id).to.equal('wrong-core');
    expect(calls.filter((c) => c.startsWith('POST'))).to.have.length(2);
  });

  it('[WCR6] a 421 naming the core already tried is not retried', async () => {
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: B } } };
      if (method === 'POST' && url === B + '/alice/auth/login') return wrongCore(B + '/');
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    const e = await caught(service.login('alice', 'pw', 'app-id'));
    expect(e.id).to.equal('wrong-core');
    expect(calls.filter((c) => c.startsWith('POST'))).to.have.length(1);
  });

  it('[WCR7] DNS-based platforms: no register lookup, no retry (unchanged)', async () => {
    stubFetch(DNS_STYLE, (method, url) => {
      if (method === 'POST' && url === 'https://alice.wcr.test.local/auth/login') return wrongCore(B + '/');
      if (method === 'POST') return { status: 200, body: { token: TOKEN } };
      return { status: 200, body: { core: { url: B + '/' } } };
    });
    const service = new pryv.Service('https://reg.wcr.test.local/service/info');
    expect(await service.apiEndpointFor('alice', TOKEN)).to.equal('https://' + TOKEN + '@alice.wcr.test.local/');
    const e = await caught(service.login('alice', 'pw', 'app-id'));
    expect(e.id).to.equal('wrong-core');
    expect(calls.filter((c) => c.includes('/cores'))).to.have.length(0);
    expect(calls.filter((c) => c.startsWith('POST'))).to.have.length(1);
  });

  it('[WCR8] apiEndpointFor: the home core, asked once per username', async () => {
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: B + '/' } } };
      if (url === A + '/reg/cores?username=bob') return { status: 200, body: { core: { url: A + '/' } } };
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    expect(await service.apiEndpointFor('alice', TOKEN)).to.equal('https://' + TOKEN + '@core-b.wcr.test.local/alice/');
    expect(await service.apiEndpointFor('alice')).to.equal(B + '/alice/');
    expect(await service.apiEndpointFor('bob')).to.equal(A + '/bob/');
    expect(coreLookups()).to.have.length(2);
  });

  it('[WCR9] apiEndpointFor: a single core (answer = the account endpoint) or no answer keeps the template', async () => {
    stubFetch(PATH_STYLE, (method, url) => {
      // a single core answers the account's endpoint, here on another public url
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: 'https://single.wcr.test.local/alice/' } } };
      return null; // 404 for anyone else
    });
    const service = new pryv.Service(A + '/reg/service/info');
    expect(await service.apiEndpointFor('alice')).to.equal(A + '/alice/');
    expect(await service.apiEndpointFor('carol')).to.equal(A + '/carol/');
    // a lookup that was not answered is asked again (the account may exist later)
    expect(await service.apiEndpointFor('carol')).to.equal(A + '/carol/');
    expect(coreLookups().filter((c) => c.endsWith('carol'))).to.have.length(2);
  });

  it('[WCR10] mfaVerify and password reset go to the home core too', async () => {
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: B + '/' } } };
      if (method === 'POST' && url === B + '/alice/mfa/verify') return { status: 200, body: { token: TOKEN } };
      if (method === 'POST' && url === B + '/alice/account/request-password-reset') return { status: 200, body: {} };
      if (method === 'POST') return wrongCore(B + '/');
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    const conn = await service.mfaVerify('alice', 'mfa-token', '123456');
    expect(conn.apiEndpoint).to.equal('https://' + TOKEN + '@core-b.wcr.test.local/alice/');
    await service.requestPasswordReset('alice', 'app-id');
    expect(posts(A)).to.have.length(0);
  });

  it('[WCR11] never an http core under an https template (register answer or coreUrl)', async () => {
    const HTTP_B = 'http://core-b.wcr.test.local';
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: HTTP_B + '/' } } };
      if (method === 'POST' && url === A + '/alice/auth/login') return wrongCore(HTTP_B + '/');
      if (method === 'POST') return { status: 200, body: { token: TOKEN } };
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    expect(await service.apiEndpointFor('alice')).to.equal(A + '/alice/');
    const e = await caught(service.login('alice', 'pw', 'app-id'));
    expect(e.id).to.equal('wrong-core');
    expect(calls.filter((c) => c.includes('http://'))).to.have.length(0);
    expect(calls.filter((c) => c.startsWith('POST'))).to.have.length(1);
  });

  it('[WCR12] an http template may use an http core (LAN, tests)', async () => {
    const HA = 'http://core-a.wcr.test.local';
    const HB = 'http://core-b.wcr.test.local';
    stubFetch({ ...PATH_STYLE, register: HA + '/reg/', api: HA + '/{username}/' }, (method, url) => {
      if (url === HA + '/reg/cores?username=alice') return { status: 200, body: { core: { url: HB + '/' } } };
      return null;
    });
    const service = new pryv.Service(HA + '/reg/service/info');
    expect(await service.apiEndpointFor('alice')).to.equal(HB + '/alice/');
  });

  // `setServiceInfo` already completes the template with its slash; the retry
  // endpoint is normalised as well, so this holds whatever path built it.
  it('[WCR13] the retry endpoint is well formed for a template without trailing slash', async () => {
    let lookups = 0;
    stubFetch({ ...PATH_STYLE, api: A + '/{username}' }, (method, url) => {
      if (url === A + '/reg/cores?username=alice') {
        return ++lookups === 1 ? { status: 503, body: {} } : { status: 200, body: { core: { url: B } } };
      }
      if (method === 'POST' && url === A + '/alice/auth/login') return wrongCore(B);
      if (method === 'POST' && url === B + '/alice/auth/login') return { status: 200, body: { token: TOKEN } };
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    const conn = await service.login('alice', 'pw', 'app-id');
    expect(conn.apiEndpoint).to.equal('https://' + TOKEN + '@core-b.wcr.test.local/alice/');
    expect(posts(B)).to.deep.equal(['POST ' + B + '/alice/auth/login']);
    expect(await service.apiEndpointFor('alice')).to.equal(B + '/alice/');
  });

  it('[WCR14] createUser does not reuse a home core looked up before the account existed', async () => {
    let created = false;
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=newbie') {
        return { status: 200, body: { core: { url: (created ? B : A) + '/' } } };
      }
      if (method === 'POST' && url === A + '/reg/users') { created = true; return { status: 201, body: { username: 'newbie' } }; }
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    expect(await service.apiEndpointFor('newbie')).to.equal(A + '/newbie/');
    const res = await service.createUser({ username: 'newbie', password: 'pw', email: 'n@example.com', hosting: 'h', appId: 'app-id' });
    expect(res.apiEndpoint).to.equal(B + '/newbie/');
  });

  it('[WCR15] mfaChallenge and resetPassword retry a confirmed 421; another port is another core', async () => {
    let lookups = 0;
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') {
        return ++lookups === 1 ? { status: 503, body: {} } : { status: 200, body: { core: { url: B + '/' } } };
      }
      if (method === 'POST' && url.startsWith(A + '/alice/')) return wrongCore(B + '/');
      if (method === 'POST' && url.startsWith(B + '/alice/')) return { status: 200, body: {} };
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    await service.mfaChallenge('alice', 'mfa-token');
    await service.resetPassword('alice', 'new-pw', 'reset-token', 'app-id');
    expect(posts(B).map((c) => c.split('/alice/')[1])).to.deep.equal(['mfa/challenge', 'account/reset-password']);
    expect(posts(A)).to.have.length(1);

    // a coreUrl on another port than the core the register names is not followed
    let bobLookups = 0;
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=bob') {
        return ++bobLookups === 1 ? { status: 503, body: {} } : { status: 200, body: { core: { url: B + '/' } } };
      }
      if (method === 'POST' && url === A + '/bob/auth/login') return wrongCore(B + ':8443/');
      if (method === 'POST') return { status: 200, body: { token: TOKEN } };
      return null;
    });
    const s2 = new pryv.Service(A + '/reg/service/info');
    const e = await caught(s2.login('bob', 'pw', 'app-id'));
    expect(e.id).to.equal('wrong-core');
    expect(calls.filter((c) => c.includes(':8443'))).to.have.length(0);
    expect(bobLookups).to.equal(2);
  });

  it('[WCR16] setServiceInfo drops the home cores resolved on the previous template', async () => {
    stubFetch(PATH_STYLE, (method, url) => {
      if (url === A + '/reg/cores?username=alice') return { status: 200, body: { core: { url: B + '/' } } };
      return null;
    });
    const service = new pryv.Service(A + '/reg/service/info');
    await service.apiEndpointFor('alice');
    await service.apiEndpointFor('alice');
    expect(coreLookups()).to.have.length(1);
    service.setServiceInfo({ ...PATH_STYLE });
    await service.apiEndpointFor('alice');
    expect(coreLookups()).to.have.length(2);
  });
});
