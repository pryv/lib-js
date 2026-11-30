/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, afterEach, expect, pryv */

const AuthController = require('../src/Auth/AuthController');
const AuthStates = require('../src/Auth/AuthStates');
const utils = require('../src/utils');

/**
 * [RQLX] The `requesterDisplay` of an auth request travels untouched.
 *
 * It is how an app names itself on the auth page when the platform's app
 * catalog does not know it. This library posts it as given and hands back
 * the echo of a core that stored it; the core validates it and the auth
 * page decides how to show it. Driven through stubbed fetches, no platform.
 */
describe('[RQLX] auth-request requesterDisplay', function () {
  const SERVICE_INFO = {
    register: 'https://reg.test.local/',
    access: 'https://reg.test.local/access',
    api: 'https://{username}.test.local/',
    name: 'Test'
  };
  const DISPLAY = {
    name: { en: 'Cycle Intelligence', fr: 'Intelligence du cycle' },
    logoUri: 'https://cdn.test.local/logo.png',
    purpose: 'Tracks your cycle'
  };
  const REQUEST = {
    requestingAppId: 'cycle-intelligence',
    requestedPermissions: [{ streamId: 'diary', level: 'read', defaultName: 'Journal' }],
    requesterDisplay: DISPLAY
  };

  let realFetch = null;
  let saved = null;
  let posted;

  /** Stub fetch: serve service-info, capture the access POST, answer it. */
  function stubFetch (accessResponse) {
    if (realFetch == null) realFetch = global.fetch;
    posted = [];
    global.fetch = async function (url, options) {
      if (String(url).includes('/access')) {
        posted.push(JSON.parse(options.body));
        return { ok: true, status: 201, json: async () => accessResponse };
      }
      return { ok: true, status: 200, json: async () => SERVICE_INFO };
    };
  }

  afterEach(function () {
    if (realFetch != null) global.fetch = realFetch;
    realFetch = null;
    if (saved != null) {
      utils.fetchPost = saved.fetchPost;
      utils.fetchGet = saved.fetchGet;
    }
    saved = null;
  });

  it('[RQLA] startAccessRequest posts requesterDisplay verbatim and returns the echo of the core', async function () {
    // The core echoes its stored form: here the logo host is not allowed, so
    // the echo comes back without `logoUri`, which is what the app reads.
    const echo = { name: DISPLAY.name, purpose: DISPLAY.purpose };
    stubFetch({ key: 'k1', authUrl: 'https://auth/', poll: 'https://poll/k1', poll_rate_ms: 1000, requesterDisplay: echo });
    const service = new pryv.Service('https://reg.test.local/service/info');
    const env = await service.startAccessRequest(REQUEST);
    expect(posted).to.have.lengthOf(1);
    expect(posted[0].requesterDisplay).to.deep.equal(DISPLAY);
    expect(env.requesterDisplay).to.deep.equal(echo);
  });

  it('[RQLB] no echo (an older core, or a platform that does not show declared names) leaves the envelope without the key', async function () {
    stubFetch({ key: 'k2', authUrl: 'https://auth/', poll: 'https://poll/k2', poll_rate_ms: 1000 });
    const service = new pryv.Service('https://reg.test.local/service/info');
    const env = await service.startAccessRequest(REQUEST);
    expect(posted[0].requesterDisplay).to.deep.equal(DISPLAY);
    expect(env.key).to.equal('k2');
    expect(env).to.not.have.property('requesterDisplay');
  });

  it('[RQLC] the sign-in button posts requesterDisplay as given and its NEED_SIGNIN state carries the echo', async function () {
    const echo = { name: 'Cycle Intelligence' };
    const bodies = [];
    saved = { fetchPost: utils.fetchPost, fetchGet: utils.fetchGet };
    utils.fetchPost = async (url, body) => {
      bodies.push(body);
      return {
        response: { ok: true, status: 201 },
        body: { status: 'NEED_SIGNIN', key: 'rk1', poll: 'https://core.test.local/reg/access/rk1', poll_rate_ms: 5, authUrl: 'https://ui.test.local/auth?key=rk1', requesterDisplay: echo }
      };
    };
    utils.fetchGet = async () => ({ response: { ok: false, status: 403 }, body: { status: 'REFUSED', reasonId: 'REFUSED_BY_USER' } });
    const seen = [];
    const auth = new AuthController({
      onStateChange: (s) => seen.push(s),
      authRequest: { requestingAppId: 'cycle-intelligence', requestedPermissions: [], credentialHandoff: 'inline', requesterDisplay: DISPLAY }
    }, { infoSync: () => SERVICE_INFO });
    auth.serviceInfo = SERVICE_INFO;
    auth.state = { status: AuthStates.INITIALIZED, serviceInfo: SERVICE_INFO };
    await auth.startAuthRequest();

    expect(bodies).to.have.lengthOf(1);
    expect(bodies[0].requesterDisplay).to.deep.equal(DISPLAY);
    const needSignin = seen.find((s) => s.status === 'NEED_SIGNIN');
    expect(needSignin.requesterDisplay).to.deep.equal(echo);
    // not carried past the decision
    const refused = seen.find((s) => s.status === 'REFUSED');
    expect(refused).to.not.have.property('requesterDisplay');
  });
});
