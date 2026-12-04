/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, expect, pryv */

// An apiEndpoint is read the way `new URL()` reads it: a check of
// `new URL(apiEndpoint).host` and the host `pryv.Connection` calls agree, or
// the endpoint is refused.
describe('[UTLP] apiEndpoint parsing', function () {
  const extract = (e) => pryv.utils.extractTokenAndAPIEndpoint(e);

  it('[UTLP1] the token is the user part of the authority, the rest is kept', function () {
    expect(extract('https://tok@alice.example.test/')).to.eql({ endpoint: 'https://alice.example.test/', token: 'tok' });
    expect(extract('https://tok@example.test/alice/')).to.eql({ endpoint: 'https://example.test/alice/', token: 'tok' });
    expect(extract('https://tok@example.test:8443/alice')).to.eql({ endpoint: 'https://example.test:8443/alice/', token: 'tok' });
    expect(extract('http://tok@127.0.0.1:3000')).to.eql({ endpoint: 'http://127.0.0.1:3000/', token: 'tok' });
    expect(extract('https://alice.example.test')).to.eql({ endpoint: 'https://alice.example.test/', token: null });
  });

  it('[UTLP2] an `@` after the authority is refused (it would move the host)', function () {
    for (const e of [
      'https://good.example.test/@evil.test/',
      'https://tok@good.example.test/p@evil.test/',
      'https://tok@good.example.test/x?y=@evil.test/',
      'https://tok@good.example.test/#@evil.test/',
      'https://good.example.test/?a=b@evil.test',
      'https://good.example.test?a@evil.test/',
      'https://good.example.test#a@evil.test/'
    ]) {
      expect(() => extract(e), e).to.throw(/ambiguous/);
      // What a caller checks with new URL(): never the host a Connection would call.
      expect(new URL(e).host).to.equal('good.example.test');
    }
  });

  it('[UTLP3] more than one `@`, a backslash, white space or a control character is refused', function () {
    for (const e of [
      'https://a@b@evil.test/',
      'https://tok@good.example.test\\@evil.test/',
      'https://tok@good.example.test\\evil.test/',
      'https://tok@good.example.test/ x',
      'https://tok@good.example.test/\tx',
      'https://tok@good.example.test/\u0000'
    ]) {
      expect(() => extract(e), JSON.stringify(e)).to.throw(/ambiguous/);
    }
  });

  it('[UTLP4] not a URL, no host, empty token: refused', function () {
    for (const e of ['blip', 'https://', 'https://@host.test/', 'https://tok@/', '//tok@host.test/', null, undefined, 42]) {
      expect(() => extract(e), String(e)).to.throw();
    }
  });

  it('[UTLP5] what is accepted calls the host new URL() names', function () {
    for (const e of ['https://tok@alice.example.test/', 'https://tok@example.test:8443/alice/', 'http://tok@[::1]:3000/', 'https://ALICE.example.test/']) {
      const { endpoint } = extract(e);
      expect(new URL(endpoint).host, e).to.equal(new URL(e).host);
      expect(new pryv.Connection(e).endpoint).to.equal(endpoint);
    }
  });

  it('[UTLP6] buildAPIEndpoint refuses a token that would change the URL', function () {
    for (const token of ['a@evil.test', 'a/b', 'a?b', 'a#b', 'a:b', 'a b', 'a\\b']) {
      expect(() => pryv.utils.buildAPIEndpoint({ token, endpoint: 'https://example.test/' }), token).to.throw(/Invalid token/);
    }
    const built = pryv.utils.buildAPIEndpoint({ token: 'ck1abc', endpoint: 'https://example.test/alice/' });
    expect(built).to.equal('https://ck1abc@example.test/alice/');
    expect(extract(built)).to.eql({ endpoint: 'https://example.test/alice/', token: 'ck1abc' });
  });

  it('[UTLP7] only http(s) with a token, host, port and path of their own grammar; new URL() must agree', function () {
    for (const e of [
      'https://tok@host:99999/', 'https://good.test%40evil.test/', 'https://tok@good.test%2Fx/', 'https://[::1/',
      'https://[tok@::1]/', 'https://u:p@h.test/', 'https://good.test?x/', 'https://good.test#x', 'https://tok%40x@h.test/',
      'https://tok@good.test/a?b', 'https://tok@g\uff0food.test/', 'https://tok@good.test/<x>/', 'https://tok@good.test/a|b/'
    ]) {
      expect(() => extract(e), e).to.throw(/ambiguous/);
    }
    for (const e of ['javascript://x.test/', 'data://x.test/', 'ws://tok@x.test/', 'file:///etc/']) {
      expect(() => extract(e), e).to.throw(/invalid URL format/);
    }
    expect(extract('https://tok@[::1]:3000/')).to.eql({ endpoint: 'https://[::1]:3000/', token: 'tok' });
    expect(extract('http://tok@pryv_core:3000/u/')).to.eql({ endpoint: 'http://pryv_core:3000/u/', token: 'tok' });
    expect(extract('HTTPS://tok@A.test/a/').token).to.equal('tok');
  });

  it('[UTLP8] decomposeAPIEndpoint names no username for another host that ends like the template', function () {
    const tpl = 'https://{username}.pryv.me/';
    expect(pryv.utils.decomposeAPIEndpoint('https://tok@evil.test/x.pryv.me/', tpl)).to.eql({ token: 'tok', username: null, host: 'evil.test' });
    expect(pryv.utils.decomposeAPIEndpoint('https://tok@alice.pryv.me/', tpl)).to.eql({ token: 'tok', username: 'alice', host: 'pryv.me' });
    expect(pryv.utils.decomposeAPIEndpoint('https://tok@h.test/alice/', 'https://h.test/{username}/')).to.eql({ token: 'tok', username: 'alice', host: 'h.test' });
  });

  it('[UTLP9] Service.buildAPIEndpoint refuses a username that would move the endpoint', function () {
    const info = { api: 'https://{username}.pryv.me/' };
    for (const username of ['evil.test/', 'a@evil.test', 'a.b', 'a:1', 'a b', '', null]) {
      expect(() => pryv.Service.buildAPIEndpoint(info, username, 'tok'), String(username)).to.throw(/Invalid username/);
    }
    expect(pryv.Service.buildAPIEndpoint(info, 'alice-1', 'tok')).to.equal('https://tok@alice-1.pryv.me/');
  });
});
