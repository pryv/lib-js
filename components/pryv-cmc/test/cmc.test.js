/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, expect, beforeEach */

const cmc = require('../src');

// Shared with the server's slug test (open-pryv.io components/cmc/test/slug.test.js):
// the slug is never sent, so both sides must compute the same bytes. Keep the two
// tables identical in both files.
// What the helper gave before names holding `--` were supported: never changes
// (every slug and stream id of an existing relationship).
const FROZEN_VECTORS = [
  { username: 'bob', host: 'pryv.me', slug: 'bob--pryv-me' },
  { username: 'provider-a', host: 'provider.example.org', slug: 'provider-a--provider-example-org' },
  { username: 'Alice', host: 'Example.COM', slug: 'alice--example-com' },
  { username: 'bob', host: 'my-host.example.org', slug: 'bob--my-host-example-org' },
  { username: 'bob', host: 'pryv.me:8443', slug: 'bob--pryv-me' },
  { username: 'bob', host: 'localhost:3000', slug: 'bob--localhost' },
  { username: 'bob', host: 'd.', slug: 'bob--d-' },
  { username: 'a-b-c-d', host: 'e-f.g-h', slug: 'a-b-c-d--e-f-g-h' },
  { username: 'u1234', host: '127.0.0.1', slug: 'u1234--127-0-0-1' },
  { username: '00000', host: '0.example', slug: '00000--0-example' },
  // Names no verified identity has (a hyphen next to the separator).
  { username: 'bob', host: '-x', slug: 'bob---x' },
  { username: 'bob-', host: 'x', slug: 'bob---x' },
  { username: 'bob-', host: '-x', slug: 'bob----x' },
];
const ESCAPE_VECTORS = [
  { username: 'ab--cd', host: 'pryv.me', slug: 'ab---cd--pryv-me', hostSlug: 'pryv-me' },
  { username: 'AB--CD', host: 'PRYV.me:443', slug: 'ab---cd--pryv-me', hostSlug: 'pryv-me', lower: 'ab--cd' },
  { username: 'a---b1', host: 'h.io', slug: 'a----b1--h-io', hostSlug: 'h-io' },
  { username: 'a--b--c', host: 'h.io', slug: 'a---b---c--h-io', hostSlug: 'h-io' },
  { username: 'bob', host: 'xn--bcher-kva.example', slug: 'bob--xn---bcher-kva-example', hostSlug: 'xn--bcher-kva-example' },
  { username: 'ab--cd', host: 'xn--p1ai.example', slug: 'ab---cd--xn---p1ai-example', hostSlug: 'xn--p1ai-example' },
  { username: 'ab--cd', host: 'd.', slug: 'ab---cd--d-', hostSlug: 'd-' },
];

describe('[CMCX] @pryv/cmc Level-0 helpers', function () {
  describe('[CMCXC] constants', function () {
    it('[CMCXCA] exposes namespace + event-type constants', function () {
      expect(cmc.NS).to.equal(':_cmc:');
      expect(cmc.NS_INBOX).to.equal(':_cmc:inbox');
      expect(cmc.NS_APPS).to.equal(':_cmc:apps');
      expect(cmc.NS_INTERNAL).to.equal(':_cmc:_internal');
      expect(cmc.NS_INTERNAL_RETRIES).to.equal(':_cmc:_internal:retries');
      expect(cmc.ET_REQUEST).to.equal('consent/request-cmc');
      expect(cmc.ET_ACCEPT).to.equal('consent/accept-cmc');
      expect(cmc.ET_CHAT).to.equal('message/chat-cmc');
      expect(cmc.ET_SYSTEM_ALERT).to.equal('notification/alert-cmc');
      expect(cmc.EVENT_TYPES_LIFECYCLE).to.include('consent/request-cmc');
      expect(cmc.EVENT_TYPES_SYSTEM).to.include('consent/scope-update-cmc');
    });
  });

  describe('[CMCXS] slug helpers', function () {
    it('[CMCXSA] slugifyHost lowercases + replaces dots with hyphens', function () {
      expect(cmc.slugifyHost('PRYV.me')).to.equal('pryv-me');
      expect(cmc.slugifyHost('a.b.c.example.org')).to.equal('a-b-c-example-org');
    });

    it('[CMCXSB] counterpartySlug joins username + host-slug with --', function () {
      expect(cmc.counterpartySlug({ username: 'alice', host: 'pryv.me' }))
        .to.equal('alice--pryv-me');
      expect(cmc.counterpartySlug({ username: 'provider-a', host: 'example.com' }))
        .to.equal('provider-a--example-com');
    });

    it('[CMCXSC] counterpartySlug rejects invalid pieces', function () {
      expect(() => cmc.counterpartySlug({ username: 'has space', host: 'a.b' })).to.throw();
      expect(() => cmc.counterpartySlug({ username: '', host: 'a.b' })).to.throw();
      expect(() => cmc.counterpartySlug({ username: 'a--b-', host: 'a.b' })).to.throw();
      expect(() => cmc.counterpartySlug({ username: 'a--b', host: '-a.b' })).to.throw();
    });

    it('[CMCXSD] parseCounterpartySlug round-trips the slug', function () {
      const s = cmc.counterpartySlug({ username: 'alice', host: 'pryv.me' });
      const parsed = cmc.parseCounterpartySlug(s);
      expect(parsed).to.deep.equal({ username: 'alice', hostSlug: 'pryv-me' });
      const escaped = cmc.counterpartySlug({ username: 'ab--cd', host: 'xn--p1ai.example' });
      expect(cmc.parseCounterpartySlug(escaped)).to.deep.equal({ username: 'ab--cd', hostSlug: 'xn--p1ai-example' });
      expect(cmc.parseChatStreamId(cmc.chatStreamUnder(cmc.appScope('my-app'), escaped)).counterparty)
        .to.deep.equal({ username: 'ab--cd', hostSlug: 'xn--p1ai-example' });
    });

    it('[CMCXSF] counterpartySlug: the vectors shared with the server (frozen, and names that hold `--`)', function () {
      for (const v of FROZEN_VECTORS) {
        expect(cmc.counterpartySlug({ username: v.username, host: v.host })).to.equal(v.slug);
      }
      for (const v of ESCAPE_VECTORS) {
        expect(cmc.counterpartySlug({ username: v.username, host: v.host })).to.equal(v.slug);
        expect(cmc.parseCounterpartySlug(v.slug)).to.deep.equal({ username: v.lower ?? v.username, hostSlug: v.hostSlug });
      }
    });

    it('[CMCXSG] exhaustive on a small alphabet: one slug per pair of names, and it reads back', function () {
      const words = [];
      let layer = [''];
      for (let n = 1; n <= 5; n++) {
        layer = layer.flatMap((w) => [w + 'a', w + '-']);
        words.push(...layer);
      }
      const slugs = new Set();
      let pairs = 0;
      for (const username of words.filter((w) => !w.endsWith('-'))) {
        for (const host of words.filter((w) => !w.startsWith('-'))) {
          const s = cmc.counterpartySlug({ username, host });
          expect(cmc.parseCounterpartySlug(s)).to.deep.equal({ username, hostSlug: host });
          slugs.add(s);
          pairs++;
        }
      }
      expect(slugs.size).to.equal(pairs);
    });

    it('[CMCXSE] parseCounterpartySlug rejects malformed input', function () {
      expect(() => cmc.parseCounterpartySlug('no-separator')).to.throw();
      expect(() => cmc.parseCounterpartySlug('a--b--c')).to.throw();
      expect(() => cmc.parseCounterpartySlug('a--')).to.throw();
      expect(() => cmc.parseCounterpartySlug('--a')).to.throw();
      expect(() => cmc.parseCounterpartySlug('a----b')).to.throw();
      expect(() => cmc.parseCounterpartySlug('Alice--pryv.me')).to.throw();
      expect(cmc.parseCounterpartySlug('bob---x')).to.deep.equal({ username: 'bob', hostSlug: '-x' });
      expect(() => cmc.parseCounterpartySlug('')).to.throw();
    });
  });

  describe('[CMCXB] stream-id builders', function () {
    it('[CMCXBA] appScope produces :_cmc:apps:<app-code>', function () {
      expect(cmc.appScope('my-app')).to.equal(':_cmc:apps:my-app');
    });

    it('[CMCXBB] chats helpers build the nested path', function () {
      const scope = cmc.appScope('my-app');
      expect(cmc.chatsParentUnder(scope)).to.equal(':_cmc:apps:my-app:chats');
      const slug = cmc.counterpartySlug({ username: 'alice', host: 'pryv.me' });
      expect(cmc.chatStreamUnder(scope, slug)).to.equal(':_cmc:apps:my-app:chats:alice--pryv-me');
    });

    it('[CMCXBC] collectors helpers build the nested path', function () {
      const scope = ':_cmc:apps:my-app:campaign-2026';
      expect(cmc.collectorsParentUnder(scope)).to.equal(':_cmc:apps:my-app:campaign-2026:collectors');
      expect(cmc.collectorStreamUnder(scope, 'alice--pryv-me'))
        .to.equal(':_cmc:apps:my-app:campaign-2026:collectors:alice--pryv-me');
    });
  });

  describe('[CMCXP] predicates + parsers', function () {
    it('[CMCXPA] isCmcStreamId true for :_cmc:* + false for non-cmc', function () {
      expect(cmc.isCmcStreamId(':_cmc:apps:foo')).to.equal(true);
      expect(cmc.isCmcStreamId(':_cmc:inbox')).to.equal(true);
      expect(cmc.isCmcStreamId('fertility')).to.equal(false);
      expect(cmc.isCmcStreamId(':_system:language')).to.equal(false);
      expect(cmc.isCmcStreamId(':system:email')).to.equal(false);
    });

    it('[CMCXPB] isAppNestedPluginStream true for chats/collectors leaves', function () {
      expect(cmc.isAppNestedPluginStream(':_cmc:apps:my-app:chats:alice--pryv-me')).to.equal(true);
      expect(cmc.isAppNestedPluginStream(':_cmc:apps:my-app:collectors:alice--pryv-me')).to.equal(true);
      expect(cmc.isAppNestedPluginStream(':_cmc:apps:my-app:study-A:chats')).to.equal(true);
      expect(cmc.isAppNestedPluginStream(':_cmc:apps:my-app:study-A')).to.equal(false);
      expect(cmc.isAppNestedPluginStream(':_cmc:apps:my-app:chats-style-data')).to.equal(false);
    });

    it('[CMCXPC] getAppCode pulls the app segment', function () {
      expect(cmc.getAppCode(':_cmc:apps:my-app')).to.equal('my-app');
      expect(cmc.getAppCode(':_cmc:apps:my-app:campaign-2026')).to.equal('my-app');
      expect(cmc.getAppCode(':_cmc:inbox')).to.equal(null);
      expect(cmc.getAppCode('fertility')).to.equal(null);
    });

    it('[CMCXPR] isReservedAccessName matches the shapes the server reserves', function () {
      // Same rule as the server: any back-channel prefix; `cmc:` and `cmc-member:`
      // only with a second `:` and an `@`.
      expect(cmc.isReservedAccessName('cmc-back-channel-')).to.equal(true);
      expect(cmc.isReservedAccessName('cmc-back-channel-alice--pryv-me')).to.equal(true);
      expect(cmc.isReservedAccessName('cmc:my-app:alice@pryv.me')).to.equal(true);
      expect(cmc.isReservedAccessName('cmc-member:my-app:alice@pryv.me')).to.equal(true);
      expect(cmc.isReservedAccessName('cmc:my-app:alice')).to.equal(false);
      expect(cmc.isReservedAccessName('cmc:my-app@pryv.me')).to.equal(false);
      expect(cmc.isReservedAccessName('cmc-member:alice@pryv.me')).to.equal(false);
      expect(cmc.isReservedAccessName('my-app-grant')).to.equal(false);
      expect(cmc.isReservedAccessName('x-cmc:my-app:alice@pryv.me')).to.equal(false);
      expect(cmc.isReservedAccessName('cmc-back-channel')).to.equal(false);
      expect(cmc.isReservedAccessName(undefined)).to.equal(false);
      expect(cmc.isReservedAccessName(42)).to.equal(false);
    });

    it('[CMCXPD] parseChatStreamId extracts scope + counterparty', function () {
      const r = cmc.parseChatStreamId(':_cmc:apps:my-app:campaign-2026:chats:alice--pryv-me');
      expect(r.appCode).to.equal('my-app');
      expect(r.scopeStreamId).to.equal(':_cmc:apps:my-app:campaign-2026');
      expect(r.counterpartySlug).to.equal('alice--pryv-me');
      expect(r.counterparty).to.deep.equal({ username: 'alice', hostSlug: 'pryv-me' });
    });

    it('[CMCXPE] parseChatStreamId returns null for non-chat ids', function () {
      expect(cmc.parseChatStreamId(':_cmc:inbox')).to.equal(null);
      expect(cmc.parseChatStreamId(':_cmc:apps:my-app:collectors:foo--bar')).to.equal(null);
      expect(cmc.parseChatStreamId('arbitrary-stream')).to.equal(null);
    });

    it('[CMCXPF] parseCollectorStreamId extracts scope + counterparty', function () {
      const r = cmc.parseCollectorStreamId(':_cmc:apps:my-app:collectors:alice--pryv-me');
      expect(r.appCode).to.equal('my-app');
      expect(r.scopeStreamId).to.equal(':_cmc:apps:my-app');
      expect(r.counterpartySlug).to.equal('alice--pryv-me');
    });

    it('[CMCXPG] parseCollectorStreamId returns null for non-collector ids', function () {
      expect(cmc.parseCollectorStreamId(':_cmc:apps:my-app:chats:foo--bar')).to.equal(null);
      expect(cmc.parseCollectorStreamId(':_cmc:apps:my-app:collectors:no-separator')).to.equal(null);
    });
  });

  describe('[CMCXE] errorIds catalogue', function () {
    it('[CMCXEA] is frozen + exposes capability + handler reasons', function () {
      expect(cmc.errorIds).to.be.frozen;
      expect(cmc.errorIds.CAPABILITY_INVALID).to.equal('cmc-capability-invalid');
      expect(cmc.errorIds.CAPABILITY_CONSUMED).to.equal('cmc-capability-consumed');
      expect(cmc.errorIds.CAPABILITY_INVALIDATED).to.equal('cmc-capability-invalidated');
      expect(cmc.errorIds.CAPABILITY_ALREADY_ACCEPTED_BY_YOU).to.equal('cmc-capability-already-accepted-by-you');
      expect(cmc.errorIds.HANDLER_DELIVERY_FAILED).to.equal('cmc-handler-delivery-failed');
      expect(cmc.errorIds.SELF_ACCEPT_FORBIDDEN).to.equal('cmc-self-accept-forbidden');
      expect(cmc.errorIds.CHAT_NO_REMOTE_APIENDPOINT).to.equal('cmc-chat-no-remote-apiendpoint');
    });

    it('[CMCXEB] does not carry the dropped CHAT_RATE_LIMITED', function () {
      expect(cmc.errorIds).to.not.have.property('CHAT_RATE_LIMITED');
    });

    it('[CMCXEC] J9 catalogue mirrors @pryv/cmc 1.1.0 server-side additions', function () {
      // Server-side errorIds shipped in open-pryv.io 2.0.0-pre.4 / cmc
      // plugin commit 0306c7e. SDK must expose the same kebab strings so
      // apps can pattern-match without parsing message text.
      expect(cmc.errorIds.CAPABILITY_TTL_OUT_OF_RANGE).to.equal('cmc-capability-ttl-out-of-range');
      expect(cmc.errorIds.CHAT_DISABLED).to.equal('cmc-chat-disabled');
      expect(cmc.errorIds.SYSTEM_MESSAGING_DISABLED).to.equal('cmc-system-messaging-disabled');
      expect(cmc.errorIds.CLIENTDATA_CMC_FORBIDDEN).to.equal('cmc-clientdata-cmc-forbidden');
      expect(cmc.errorIds.RESERVED_STREAM_UNDELETABLE).to.equal('cmc-reserved-stream-undeletable');
      expect(cmc.errorIds.COUNTERPARTY_IDENTITY_MISSING).to.equal('cmc-counterparty-identity-missing');
      expect(cmc.errorIds.HANDLER_MISSING_CAPABILITY_ID).to.equal('cmc-handler-missing-capability-id');
    });

    it('[CMCXED] mirrors the offer, grant, revocation and protected-write reasons', function () {
      expect(cmc.errorIds.PROTECTED_EVENT_WRITE).to.equal('cmc-protected-event-write');
      expect(cmc.errorIds.ACCEPT_REQUIRES_PERSONAL_TOKEN).to.equal('cmc-accept-requires-personal-token');
      expect(cmc.errorIds.GRANTED_PERMISSIONS_NOT_SUBSET).to.equal('cmc-granted-permissions-not-subset');
      expect(cmc.errorIds.REVOKE_FORBIDDEN).to.equal('cmc-revoke-forbidden');
      expect(cmc.errorIds.USER_CHOICE_NOT_ALLOWED).to.equal('cmc-consent-user-choice-not-allowed');
      expect(cmc.errorIds.SCOPE_UPDATE_TARGET_STREAM_MISMATCH).to.equal('cmc-scope-update-target-stream-mismatch');
      expect(cmc.errorIds.SCOPE_UPDATE_TARGET_STALE).to.equal('stale-access-id');
      expect(cmc.errorIds.SCOPE_UPDATE_NARROWING_INCOMPLETE).to.equal('cmc-scope-update-narrowing-incomplete');
    });

    it('[CMCXEE] mirrors the counterparty identity, internal-stream grant and authorship reasons', function () {
      expect(cmc.errorIds.COUNTERPARTY_UNVERIFIED).to.equal('cmc-counterparty-unverified');
      expect(cmc.errorIds.COUNTERPARTY_VERIFICATION_UNAVAILABLE).to.equal('cmc-counterparty-verification-unavailable');
      expect(cmc.errorIds.PEER_HOST_NOT_ALLOWED).to.equal('cmc-peer-host-not-allowed');
      expect(cmc.errorIds.CAPABILITY_OFFER_NOT_MINTED).to.equal('cmc-capability-offer-not-minted');
      expect(cmc.errorIds.INCOMING_ACCEPT_GRANT_MISMATCH).to.equal('cmc-incoming-accept-grant-mismatch');
      expect(cmc.errorIds.INCOMING_ACCEPT_GRANT_UNREADABLE).to.equal('cmc-incoming-accept-grant-unreadable');
      expect(cmc.errorIds.BACK_CHANNEL_ENDPOINT_MISMATCH).to.equal('cmc-back-channel-endpoint-mismatch');
      expect(cmc.errorIds.MINT_IDENTITY_UNAVAILABLE).to.equal('cmc-mint-identity-unavailable');
      expect(cmc.errorIds.PROTECTED_STREAM_GRANT).to.equal('cmc-protected-stream-grant');
      expect(cmc.errorIds.COUNTERPARTY_NOT_AUTHOR).to.equal('cmc-counterparty-not-author');
    });

    it('[CMCXEF] mirrors the counterparty identity conflict reason', function () {
      expect(cmc.errorIds.COUNTERPARTY_IDENTITY_CONFLICT).to.equal('cmc-counterparty-identity-conflict');
    });

    it('[CMCXEG] mirrors the destination, conflict-check and accept-retry reasons', function () {
      expect(cmc.errorIds.COUNTERPARTY_CONFLICT_CHECK_FAILED).to.equal('cmc-counterparty-conflict-check-failed');
      expect(cmc.errorIds.CAPABILITY_DESTINATION_REFUSED).to.equal('cmc-capability-destination-refused');
      expect(cmc.errorIds.HANDLER_DESTINATION_REFUSED).to.equal('cmc-handler-destination-refused');
      expect(cmc.errorIds.HANDLER_ACCEPT_AWAITING_PAIRING).to.equal('cmc-handler-accept-awaiting-pairing');
      expect(cmc.errorIds.INCOMING_ACCEPT_UNFINISHED).to.equal('cmc-incoming-accept-unfinished');
      expect(cmc.errorIds.INCOMING_ACCEPT_LINK_CLAIMED).to.equal('cmc-incoming-accept-link-claimed');
      expect(cmc.errorIds.INCOMING_ACCEPT_CAPABILITY_UNREADABLE).to.equal('cmc-incoming-accept-capability-unreadable');
    });

    it('[CMCXEH] mirrors the rest of the server catalogue, the capability-not-found id under its prefixed value', function () {
      expect(cmc.errorIds.CAPABILITY_ACCESS_NOT_FOUND).to.equal('cmc-capability-access-not-found');
      expect(cmc.errorIds.INVALIDATE_LINK_FAILED).to.equal('cmc-invalidate-link-failed');
      expect(cmc.errorIds.EVENT_TYPE_NOT_ALLOWED).to.equal('cmc-event-type-not-allowed');
      expect(cmc.errorIds.INCOMING_ACCEPT_LINK_CLAIMED).to.equal('cmc-incoming-accept-link-claimed');
      expect(cmc.errorIds.DISPATCH_HANDLER_THREW).to.equal('cmc-dispatch-handler-threw');
      expect(cmc.errorIds.MINT_MISSING_USER).to.equal('cmc-mint-missing-user');
      expect(cmc.errorIds.CAPABILITY_REQUEST_APP_SCOPE_REQUIRED).to.equal('cmc-capability-request-app-scope-required');
      expect(cmc.errorIds.CAPABILITY_REQUEST_APP_ID_INVALID).to.equal('cmc-capability-request-app-id-invalid');
      expect(cmc.errorIds.RESERVED_ACCESS_NAME).to.equal('cmc-reserved-access-name');
      // Every value is a distinct id.
      const values = Object.values(cmc.errorIds);
      expect(new Set(values).size).to.equal(values.length);
    });
  });
});

// --- Level-1 protocol functions ---

/**
 * Stub Connection — records (method, params) calls and replays canned
 * responses from a queue or a per-method handler. Mirrors enough of the
 * real `pryv.Connection.apiOne` surface for unit tests:
 *   apiOne(method, params, expectedKey)
 * Returns `result[expectedKey]` (or the full result if no key).
 */
function makeStubConnection (options) {
  options = options || {};
  const handlers = options.handlers || {};
  const calls = [];
  return {
    calls,
    async apiOne (method, params, expectedKey) {
      calls.push({ method, params, expectedKey });
      const handler = handlers[method];
      if (handler == null) {
        throw new Error('stubConnection: no handler for method "' + method + '"');
      }
      const result = typeof handler === 'function' ? await handler(params, calls.length - 1) : handler;
      if (result && result.error) throw result.error;
      if (expectedKey != null) return result[expectedKey];
      return result;
    },
    async api (apiCalls) {
      const out = [];
      for (const c of apiCalls) {
        try {
          const r = await this.apiOne(c.method, c.params);
          out.push(r);
        } catch (e) {
          out.push({ error: { message: e.message } });
        }
      }
      return out;
    }
  };
}

/**
 * A `pryv` module whose capability connection fails to read the offer,
 * offline: the best-effort offer read of acceptInvite / refuseInvite /
 * declineMembership then proceeds without touching the network.
 */
function offlinePryvOfferReadFails () {
  return {
    Connection: function () {
      return { apiOne: async function () { throw new Error('offer read failed (offline stub)'); } };
    }
  };
}

describe('[CMCL1] @pryv/cmc Level-1 protocol functions', function () {
  describe('[CMCL1I] createInvite', function () {
    it('[CMCL1IA] posts a consent/request-cmc with capabilityRequested:true', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return {
              event: {
                id: 'evt-001',
                streamIds: params.streamIds,
                type: params.type,
                content: Object.assign({}, params.content, {
                  capabilityUrl: 'https://t0k3n@alice.example.com/',
                  capabilityExpiresAt: 1735776000,
                  status: 'pending'
                })
              }
            };
          }
        }
      });
      const res = await cmc.createInvite(conn, {
        appCode: 'my-app',
        scopeStreamId: ':_cmc:apps:my-app:study-A',
        displayName: 'Provider A',
        requestedPermissions: [{ streamId: 'fertility', level: 'read' }]
      });
      expect(conn.calls).to.have.length(1);
      expect(conn.calls[0].method).to.equal('events.create');
      expect(conn.calls[0].params.type).to.equal('consent/request-cmc');
      expect(conn.calls[0].params.content.capabilityRequested).to.equal(true);
      expect(conn.calls[0].params.content.request.permissions).to.deep.equal([{ streamId: 'fertility', level: 'read' }]);
      expect(conn.calls[0].params.content.requesterMeta.displayName).to.equal('Provider A');
      expect(conn.calls[0].params.content.requesterMeta.appId).to.equal('my-app');
      expect(res.inviteEventId).to.equal('evt-001');
      expect(res.capabilityUrl).to.equal('https://t0k3n@alice.example.com/');
      expect(res.mode).to.equal('single-use');
      expect(res.expiresAt).to.equal(1735776000);
    });

    it('[CMCL1IAT] passes accessType through to request.accessType (delegable app grant)', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'evt-at', streamIds: params.streamIds, content: Object.assign({}, params.content, { capabilityUrl: 'https://t@x/' }) } };
          }
        }
      });
      await cmc.createInvite(conn, {
        appCode: 'my-app',
        scopeStreamId: ':_cmc:apps:my-app',
        displayName: 'P',
        requestedPermissions: [{ streamId: 'body', level: 'manage' }],
        accessType: 'app'
      });
      expect(conn.calls[0].params.content.request.accessType).to.equal('app');
    });

    it('[CMCL1IATD] omits accessType when not provided (server defaults to shared)', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'evt-atd', streamIds: params.streamIds, content: Object.assign({}, params.content, { capabilityUrl: 'https://t@x/' }) } };
          }
        }
      });
      await cmc.createInvite(conn, {
        appCode: 'my-app',
        scopeStreamId: ':_cmc:apps:my-app',
        displayName: 'P',
        requestedPermissions: [{ streamId: 'body', level: 'read' }]
      });
      expect(conn.calls[0].params.content.request).to.not.have.property('accessType');
    });

    it('[CMCL1IB] open-link mode propagates capability.mode', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return {
              event: {
                id: 'evt-002',
                streamIds: params.streamIds,
                content: Object.assign({}, params.content, {
                  capabilityUrl: 'https://...@x/',
                  capabilityExpiresAt: 1
                })
              }
            };
          }
        }
      });
      const res = await cmc.createInvite(conn, {
        appCode: 'my-app',
        scopeStreamId: ':_cmc:apps:my-app',
        displayName: 'P',
        requestedPermissions: [],
        mode: 'open-link'
      });
      expect(conn.calls[0].params.content.capability).to.deep.equal({ mode: 'open-link' });
      expect(res.mode).to.equal('open-link');
    });

    function echoConnection (serverExpiresAt) {
      return makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return {
              event: {
                id: 'evt-exp',
                streamIds: params.streamIds,
                content: Object.assign({}, params.content, {
                  capabilityUrl: 'https://t@x/',
                  capabilityExpiresAt: serverExpiresAt === undefined ? params.content.request.expiresAt : serverExpiresAt
                })
              }
            };
          }
        }
      });
    }
    const INVITE = { appCode: 'my-app', scopeStreamId: ':_cmc:apps:my-app', displayName: 'P', requestedPermissions: [] };

    it('[CMCL1IC] open-link with expiresAt null sends null and returns expiresAt null', async function () {
      const conn = echoConnection();
      const res = await cmc.createInvite(conn, Object.assign({}, INVITE, { mode: 'open-link', expiresAt: null }));
      expect(conn.calls[0].params.content.request).to.have.property('expiresAt', null);
      expect(res.expiresAt).to.equal(null);
    });

    it('[CMCL1ID] single-use with expiresAt null throws before writing anything', async function () {
      const conn = echoConnection();
      let caught;
      try {
        await cmc.createInvite(conn, Object.assign({}, INVITE, { expiresAt: null }));
      } catch (e) { caught = e; }
      expect(caught).to.be.instanceOf(cmc.CmcError);
      expect(caught.id).to.equal('cmc-capability-no-expiry-not-allowed');
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCL1IE] a core that predates no-expiry answers a number: the result carries it', async function () {
      const conn = echoConnection(1735776000);
      const res = await cmc.createInvite(conn, Object.assign({}, INVITE, { mode: 'open-link', expiresAt: null }));
      expect(res.expiresAt).to.equal(1735776000);
    });

    it('[CMCL1IF] open-link expiresAt two years ahead is sent as is (no client-side cap)', async function () {
      const twoYears = Math.floor(Date.now() / 1000) + 2 * 365 * 24 * 60 * 60;
      const conn = echoConnection();
      const res = await cmc.createInvite(conn, Object.assign({}, INVITE, { mode: 'open-link', expiresAt: twoYears }));
      expect(conn.calls[0].params.content.request.expiresAt).to.equal(twoYears);
      expect(res.expiresAt).to.equal(twoYears);
    });
  });

  describe('[CMCL1L] listInvites', function () {
    it('[CMCL1LA] uses default scope + maps events to records', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function (params) {
            expect(params.types).to.deep.equal(['consent/request-cmc']);
            return {
              events: [{
                id: 'evt-a',
                streamIds: [':_cmc:apps:my-app'],
                content: {
                  capabilityUrl: 'https://x/',
                  status: 'pending',
                  capabilityExpiresAt: 4102444800 // 2100, still pending
                }
              }]
            };
          }
        }
      });
      const r = await cmc.listInvites(conn);
      expect(conn.calls[0].params.streams).to.deep.equal([':_cmc:apps']);
      expect(r.items).to.have.length(1);
      expect(r.items[0].inviteEventId).to.equal('evt-a');
      expect(r.items[0].status).to.equal('pending');
      expect(r.truncated).to.equal(false);
    });

    it('[CMCL1LB] truncated:true when count matches limit', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return { events: [{ id: '1', streamIds: ['a'], content: {} }, { id: '2', streamIds: ['a'], content: {} }] };
          }
        }
      });
      const r = await cmc.listInvites(conn, { limit: 2 });
      expect(r.truncated).to.equal(true);
    });
  });

  describe('[CMCL1O] readOffer', function () {
    /**
     * Build a fake `pryv` module that returns a connection-like stub
     * for `new pryv.Connection(url)`. The stub records every apiOne
     * call so we can assert its wire-shape (Pryv's events.get takes
     * `streams` — NOT `streamIds`, which is the write target on
     * events.create. The api-server schema rejects the wrong field with
     * `OBJECT_ADDITIONAL_PROPERTIES`).
     *
     * Bug history: readOffer used to call events.get with
     * `streamIds: [...]`, which the api-server rejected at the schema
     * layer — every `cmc.readOffer(url)` threw on the first await.
     * Existing unit tests passed only because they exercised
     * `acceptInvite` (which catches readOffer errors silently) and
     * never asserted on the wire-shape of the inner call.
     */
    function fakePryvWithApiOne (apiOneFn) {
      const stub = {
        apiOne: apiOneFn,
        service: { info: async () => { throw new Error('not stubbed'); } },
        accessInfo: async () => { throw new Error('not stubbed'); }
      };
      return {
        Connection: function () { return stub; },
        utils: { decomposeAPIEndpoint: () => ({ username: null, host: '' }) },
        _stub: stub
      };
    }

    it('[CMCL1OA] calls events.get WITHOUT a streams filter — relies on capability-access permissions to narrow the response', async function () {
      // Bug history (two PRs back-to-back):
      //   1. PR #67 fixed `streamIds → streams` (api-server schema rejects
      //      `streamIds` on events.get with OBJECT_ADDITIONAL_PROPERTIES).
      //   2. PR #68 fixed the resulting `unknown-referenced-resource` —
      //      the parent stream `:_cmc:_internal:offer` is NOT
      //      auto-provisioned on every user account (only the
      //      per-capability children `:_cmc:_internal:offer:<capId>` are,
      //      and the accepter doesn't know <capId> from the capabilityUrl).
      //      The capability access's permissions already narrow the
      //      response to the one offer event this token can read; a
      //      streams filter at the request level is wrong.
      //
      // Contract: events.get is called WITHOUT a `streams` field (and
      // without the typo `streamIds`). The `types` filter is kept as
      // defense in case the offer stream ever holds more than one event
      // in future revisions.
      const calls = [];
      const fakePryv = fakePryvWithApiOne(async function (method, params, expectedKey) {
        calls.push({ method, params, expectedKey });
        if (method === 'events.get') {
          return { events: [{ id: 'offer-1', content: { request: { permissions: [], consent: { en: 'ok' } }, requesterMeta: { displayName: 'X' } } }] }[expectedKey];
        }
        throw new Error('unexpected method: ' + method);
      });
      await cmc.readOffer('https://Tok@example.com/', { pryv: fakePryv });
      const getCall = calls.find(function (c) { return c.method === 'events.get'; });
      expect(getCall, 'expected one events.get call').to.exist;
      expect(getCall.params).to.not.have.property('streams');
      expect(getCall.params).to.not.have.property('streamIds');
      expect(getCall.params).to.have.property('types');
      expect(getCall.params.types).to.deep.equal(['consent/request-cmc']);
    });
  });

  describe('[CMCL1G] getInviteStatus', function () {
    it('[CMCL1GA] reads events.getOne by id and returns InviteRecord', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': function (params) {
            expect(params.id).to.equal('evt-1');
            return {
              event: {
                id: 'evt-1',
                streamIds: [':_cmc:apps:my-app'],
                content: { capabilityUrl: 'https://x/', status: 'completed', capabilityExpiresAt: 9 }
              }
            };
          }
        }
      });
      const r = await cmc.getInviteStatus(conn, 'evt-1');
      expect(r.status).to.equal('completed');
      expect(r.inviteEventId).to.equal('evt-1');
    });

    function statusOf (content) {
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': function () {
            return { event: { id: 'evt-s', streamIds: [':_cmc:apps:my-app'], content } };
          }
        }
      });
      return cmc.getInviteStatus(conn, 'evt-s');
    }

    it('[CMCL1GB] a pending invite past its expiresAt reports status expired', async function () {
      const r = await statusOf({ capabilityUrl: 'https://x/', status: 'pending', capabilityExpiresAt: 1000 });
      expect(r.status).to.equal('expired');
    });

    it('[CMCL1GC] an invite without expiry stays pending', async function () {
      const r = await statusOf({ capabilityUrl: 'https://x/', status: 'pending', capabilityExpiresAt: null, request: { expiresAt: null } });
      expect(r.status).to.equal('pending');
      expect(r.expiresAt).to.equal(null);
    });

    it('[CMCL1GD] a past expiresAt never overrides a terminal status', async function () {
      const r = await statusOf({ capabilityUrl: 'https://x/', status: 'completed', capabilityExpiresAt: 1000 });
      expect(r.status).to.equal('completed');
    });

    it('[CMCL1GE] an accepted invite maps counterparty, acceptedAt and backChannelAccessId', async function () {
      const r = await statusOf({
        capabilityUrl: 'https://x/',
        status: 'accepted',
        capabilityExpiresAt: 1000,
        acceptedBy: { username: 'bob', host: 'b.example.com' },
        acceptedAt: 1500,
        backChannelAccessId: 'bc-1'
      });
      expect(r.status).to.equal('accepted');
      expect(r.counterparty).to.deep.equal({ username: 'bob', host: 'b.example.com' });
      expect(r.acceptedAt).to.equal(1500);
      expect(r.backChannelAccessId).to.equal('bc-1');
    });

    it('[CMCL1GF] a refused invite maps counterparty from refusedBy', async function () {
      const r = await statusOf({ capabilityUrl: 'https://x/', status: 'refused', refusedBy: { username: 'bob', host: 'b.example.com' } });
      expect(r.status).to.equal('refused');
      expect(r.counterparty).to.deep.equal({ username: 'bob', host: 'b.example.com' });
      expect(r.backChannelAccessId).to.equal(null);
    });

    it('[CMCL1GG] revoked and invalidated pass through, never derived as expired', async function () {
      for (const status of ['revoked', 'invalidated']) {
        const r = await statusOf({ capabilityUrl: 'https://x/', status, capabilityExpiresAt: 1000 });
        expect(r.status).to.equal(status);
      }
    });
  });

  describe('[CMCL1LA2] listInviteAccepters', function () {
    it('[CMCL1LI] reads the invite then lists the live relationship accesses carrying its capabilityId', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': function (params) {
            expect(params.id).to.equal('inv-1');
            return { event: { id: 'inv-1', content: { capabilityId: 'cap-1' } } };
          },
          'accesses.get': function () {
            return {
              accesses: [
                { id: 'bc-1', created: 100, clientData: { cmc: { role: 'counterparty', capabilityId: 'cap-1', scopeStreamId: ':_cmc:apps:a:s', counterparty: { username: 'bob', host: 'b.example.com' } } } },
                { id: 'bc-2', created: 200, clientData: { cmc: { role: 'counterparty', capabilityId: 'cap-other', counterparty: { username: 'carol', host: 'c.example.com' } } } },
                { id: 'cap-acc', created: 50, clientData: { cmc: { kind: 'capability', capabilityId: 'cap-1' } } },
                { id: 'plain', created: 10, clientData: {} }
              ]
            };
          }
        }
      });
      const r = await cmc.listInviteAccepters(conn, { inviteEventId: 'inv-1' });
      expect(r.items).to.deep.equal([
        { username: 'bob', host: 'b.example.com', acceptedAt: 100, backChannelAccessId: 'bc-1', scopeStreamId: ':_cmc:apps:a:s' }
      ]);
    });

    it('[CMCL1LJ] throws when the invite carries no capabilityId', async function () {
      const conn = makeStubConnection({
        handlers: { 'events.getOne': function () { return { event: { id: 'inv-2', content: {} } }; } }
      });
      let err = null;
      try { await cmc.listInviteAccepters(conn, { inviteEventId: 'inv-2' }); } catch (e) { err = e; }
      expect(err).to.be.an('error');
      expect(err.message).to.match(/capabilityId/);
    });
  });

  describe('[LRLS] listRelationships', function () {
    const TEAM_A = ':_cmc:apps:practice:team-a';
    const LIVE = {
      id: 'cmcrl_aaaa',
      time: 1700000000,
      streamIds: [TEAM_A],
      content: {
        counterparty: { username: 'patient', host: 'pryv.me', apiEndpoint: 'https://secret@patient.pryv.me/' },
        scopeStreamId: TEAM_A,
        appCode: 'practice',
        inviteEventId: 'inv-open',
        mode: 'open-link',
        membership: false,
        features: { chat: true, systemMessaging: true, reach: true },
        state: 'live',
        acceptedAt: 1700000500
      }
    };
    const ENDED = {
      id: 'cmcrl_bbbb',
      time: 1690000000,
      streamIds: [TEAM_A + ':sub'],
      content: {
        counterparty: { username: 'former', host: 'other.example.com' },
        scopeStreamId: TEAM_A + ':sub',
        appCode: 'practice',
        inviteEventId: 'inv-single',
        mode: 'single-use',
        membership: false,
        features: { chat: false, systemMessaging: true },
        state: 'ended',
        acceptedAt: 1690000000,
        endedAt: 1695000000,
        endedBy: 'counterparty'
      }
    };
    // A record missing most fields still maps (tolerant reader).
    const SPARSE = { id: 'cmcrl_cccc', streamIds: [TEAM_A], content: { counterparty: { username: 'Not Slug Safe', host: 'pryv.me' }, state: 'live', mode: 'other' } };

    function rosterConn (events) {
      return makeStubConnection({ handlers: { 'events.get': { events } } });
    }

    it('[LRLS1] maps consent/relationship-cmc events to records, filters by state (live by default, ended, all), ignores ids the server did not make', async function () {
      const conn = rosterConn([LIVE, ENDED, SPARSE]);
      const live = await cmc.listRelationships(conn, { scopeStreamId: TEAM_A });
      expect(conn.calls[0].params).to.deep.equal({ streams: [TEAM_A], types: ['consent/relationship-cmc'], limit: 1000 });
      expect(live.truncated).to.equal(false);
      expect(live.relationships.map(r => r.relationshipEventId)).to.deep.equal(['cmcrl_aaaa', 'cmcrl_cccc']);
      expect(live.relationships[0]).to.deep.equal({
        relationshipEventId: 'cmcrl_aaaa',
        counterparty: { username: 'patient', host: 'pryv.me' },
        peerSlug: 'patient--pryv-me',
        scopeStreamId: TEAM_A,
        appCode: 'practice',
        inviteEventId: 'inv-open',
        mode: 'open-link',
        membership: false,
        features: { chat: true, systemMessaging: true, reach: true },
        state: 'live',
        acceptedAt: 1700000500,
        endedAt: null,
        endedBy: null,
        time: 1700000000
      });
      // identity only: anything else a record carries is never copied
      expect(JSON.stringify(live.relationships)).to.not.include('secret');
      expect(live.relationships[1]).to.deep.include({
        peerSlug: null, mode: null, appCode: null, inviteEventId: null, features: null, membership: false, scopeStreamId: TEAM_A, time: null
      });

      const ended = await cmc.listRelationships(conn, { scopeStreamId: TEAM_A, state: 'ended' });
      expect(ended.relationships).to.have.length(1);
      expect(ended.relationships[0]).to.deep.include({
        relationshipEventId: 'cmcrl_bbbb', state: 'ended', endedAt: 1695000000, endedBy: 'counterparty', peerSlug: 'former--other-example-com'
      });
      // a record written before reach existed reads reach false
      expect(ended.relationships[0].features).to.deep.equal({ chat: false, systemMessaging: true, reach: false });

      const all = await cmc.listRelationships(conn, { scopeStreamId: TEAM_A, state: 'all' });
      expect(all.relationships).to.have.length(3);

      // a look-alike written by a client (cuid id, possible on a core without records) is ignored
      const forged = Object.assign({}, LIVE, { id: 'ckforged000000000000000000' });
      const withForged = await cmc.listRelationships(rosterConn([forged, LIVE, { type: 'x' }]), { scopeStreamId: TEAM_A });
      expect(withForged.relationships.map(r => r.relationshipEventId)).to.deep.equal(['cmcrl_aaaa']);

      // default scope is the apps root; an unknown state throws before reading
      await cmc.listRelationships(conn);
      expect(conn.calls[3].params.streams).to.deep.equal([':_cmc:apps']);
      let err;
      try { await cmc.listRelationships(conn, { state: 'revoked' }); } catch (e) { err = e; }
      expect(err).to.be.an('error');
      expect(err.message).to.match(/params.state/);
      expect(conn.calls).to.have.length(4);
    });

    it('[LRLS2] truncated when the events read reach limit, whatever the state filter keeps; toTime pages back from the beginning', async function () {
      const conn = rosterConn([LIVE, ENDED]);
      const r = await cmc.listRelationships(conn, { scopeStreamId: TEAM_A, limit: 2 });
      expect(r.relationships).to.have.length(1);
      expect(r.truncated).to.equal(true);
      const older = await cmc.listRelationships(conn, { scopeStreamId: TEAM_A, limit: 2, toTime: 1699999999 });
      expect(conn.calls[1].params).to.deep.equal({
        streams: [TEAM_A], types: ['consent/relationship-cmc'], limit: 2, toTime: 1699999999, fromTime: 0
      });
      expect(older.truncated).to.equal(true);
      await cmc.listRelationships(conn, { scopeStreamId: TEAM_A, fromTime: 1600000000, toTime: 1699999999 });
      expect(conn.calls[2].params).to.include({ fromTime: 1600000000, toTime: 1699999999 });
      const short = await cmc.listRelationships(rosterConn(null), { scopeStreamId: TEAM_A });
      expect(short).to.deep.equal({ relationships: [], truncated: false });
    });
  });

  describe('[CMCL1R] revokeRelationship / revokeAcceptance', function () {
    it('[CMCL1RA] revokeRelationship posts consent/revoke-cmc with accessId', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            expect(params.type).to.equal('consent/revoke-cmc');
            return { event: { id: 'rev-1', streamIds: params.streamIds, content: params.content } };
          }
        }
      });
      const r = await cmc.revokeRelationship(conn, {
        scopeStreamId: ':_cmc:apps:my-app',
        accessId: 'abc123',
        reason: { en: 'done' },
        waitForCompletion: false
      });
      expect(conn.calls[0].params.content).to.deep.equal({ accessId: 'abc123', reason: { en: 'done' } });
      expect(r).to.deep.equal({ revokeEventId: 'rev-1', status: 'pending' });
    });

    it('[CMCL1RC] revokeRelationship({inviteEventId}) resolves backChannelAccessId via inbox lookup', async function () {
      // Doctor-side convenience path: the SDK looks up the inbox accept
      // event matching the original inviteEventId, reads the back-channel
      // accessId stamped by the plugin (handleIncomingAccept stamps
      // `inviteEventId` on the inbox mirror from the capability access's
      // `clientData.cmc.requestEventId`). Then issues the revoke.
      //
      // Contract: the lookup matches when the inbox event content carries
      // `inviteEventId === givenInviteEventId`. The backChannelAccessId
      // stamped by the plugin (also a PR #72 deliverable) is what
      // becomes `content.accessId` on the revoke event.
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': function (params) {
            expect(params.id).to.equal('inv-trigger-42');
            return { event: { id: 'inv-trigger-42', streamIds: [':_cmc:apps:my-app:study-1'], content: {} } };
          },
          'events.get': function (params) {
            // Lookup on :_cmc:inbox for ET_ACCEPT.
            expect(params.streams).to.deep.equal([':_cmc:inbox']);
            expect(params.types).to.deep.equal(['consent/accept-cmc']);
            return {
              events: [
                // Decoy: an unrelated accept.
                { id: 'inbox-other', content: { inviteEventId: 'inv-trigger-99', backChannelAccessId: 'acc-other' } },
                // Match: the one we're after.
                { id: 'inbox-42', content: { inviteEventId: 'inv-trigger-42', backChannelAccessId: 'acc-back-42' } }
              ]
            };
          },
          'events.create': function (params) {
            expect(params.type).to.equal('consent/revoke-cmc');
            return { event: { id: 'rev-3', streamIds: params.streamIds, content: params.content } };
          }
        }
      });
      await cmc.revokeRelationship(conn, { inviteEventId: 'inv-trigger-42', reason: { en: 'done' }, waitForCompletion: false });
      const revokeCall = conn.calls.find(function (c) { return c.method === 'events.create'; });
      expect(revokeCall, 'revoke events.create call must exist').to.exist;
      expect(revokeCall.params.streamIds).to.deep.equal([':_cmc:apps:my-app:study-1']);
      expect(revokeCall.params.content.accessId).to.equal('acc-back-42');
      expect(revokeCall.params.content.reason).to.deep.equal({ en: 'done' });
    });

    it('[CMCL1RD] revokeRelationship({inviteEventId}) throws when inbox has no matching accept (mirror missing inviteEventId)', async function () {
      // Defensive: the pre-Phase-1.1 plugin doesn't stamp inviteEventId
      // on the inbox mirror. The SDK lookup falls through to `match ==
      // null` and throws cleanly — caller can fall back to the
      // {accessId, scopeStreamId} power-user path.
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': function () {
            return { event: { id: 'inv-trigger-99', streamIds: [':_cmc:apps:my-app'], content: {} } };
          },
          'events.get': function () {
            return {
              events: [
                // Mirror present but without inviteEventId — older plugin shape.
                { id: 'inbox-99', content: { backChannelAccessId: 'acc-back-99' } }
              ]
            };
          }
        }
      });
      let err = null;
      try { await cmc.revokeRelationship(conn, { inviteEventId: 'inv-trigger-99' }); } catch (e) { err = e; }
      expect(err, 'expected throw').to.exist;
      expect(err.message).to.match(/no inbox accept found/);
    });

    it('[CMCL1RB] revokeAcceptance also posts consent/revoke-cmc', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            expect(params.type).to.equal('consent/revoke-cmc');
            return { event: { id: 'rev-2', streamIds: params.streamIds, content: params.content } };
          }
        }
      });
      await cmc.revokeAcceptance(conn, {
        scopeStreamId: ':_cmc:apps:patient:incoming',
        accessId: 'def456',
        waitForCompletion: false
      });
      expect(conn.calls).to.have.length(1);
    });
  });

  describe('[LVSYN] revoke helpers wait for the outcome', function () {
    // A connection whose revoke write answers `pending` and whose reads of the
    // trigger answer, in turn, the statuses given (the last one repeats).
    function revokeConn (statuses, opts) {
      opts = opts || {};
      let reads = 0;
      return makeStubConnection({
        handlers: {
          'events.create': function (params) {
            if (opts.createError) throw opts.createError;
            return { event: { id: 'rev-9', streamIds: params.streamIds, createdBy: opts.createdBy || 'caller-acc', content: { ...params.content, status: 'pending' } } };
          },
          'events.getOne': function (params) {
            if (params.id === 'mreq-9') {
              return { event: { id: 'mreq-9', streamIds: [':_cmc:apps:practice'], content: { status: 'accepted', backChannelAccessId: 'bc-9' } } };
            }
            expect(params.id).to.equal('rev-9');
            const s = statuses[Math.min(reads++, statuses.length - 1)];
            if (s instanceof Error) throw s;
            return { event: { id: 'rev-9', content: typeof s === 'string' ? { status: s } : s } };
          }
        }
      });
    }
    const FAST = { completionPollIntervalMs: 1 };

    it('[LVSYN1] leaveMembership throws a CmcError carrying the trigger failure reason when the revoke ends failed', async function () {
      const conn = revokeConn(['pending', { status: 'failed', failure: { reason: 'cmc-revoke-forbidden', detail: { accessId: 'bc-9' } } }]);
      let err;
      try { await cmc.leaveMembership(conn, { inviteEventId: 'mreq-9', ...FAST }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-revoke-forbidden');
      expect(err.cause).to.deep.include({ revokeEventId: 'rev-9', reason: 'cmc-revoke-forbidden' });
      const create = conn.calls.find(c => c.method === 'events.create');
      expect(create.params.content).to.deep.equal({ accessId: 'bc-9' });
    });

    it('[LVSYN2] resolves { revokeEventId, status: completed } once the trigger completes (leave, revokeRelationship, revokeAcceptance)', async function () {
      expect(await cmc.leaveMembership(revokeConn(['pending', 'delivered', 'completed']), { inviteEventId: 'mreq-9', ...FAST }))
        .to.deep.equal({ revokeEventId: 'rev-9', status: 'completed' });
      expect(await cmc.revokeRelationship(revokeConn(['completed']), { accessId: 'bc-9', scopeStreamId: ':_cmc:apps:practice', ...FAST }))
        .to.deep.equal({ revokeEventId: 'rev-9', status: 'completed' });
      expect(await cmc.revokeAcceptance(revokeConn(['completed']), { accessId: 'dg-9', scopeStreamId: ':_cmc:apps:x', ...FAST }))
        .to.deep.equal({ revokeEventId: 'rev-9', status: 'completed' });
    });

    it('[LVSYN3] a write refused with cmc-revoke-forbidden throws that CmcError, with the API error as cause', async function () {
      const apiError = Object.assign(new Error('forbidden'), { innerObject: { id: 'forbidden', data: { id: 'cmc-revoke-forbidden', accessId: 'bc-9' } } });
      const conn = revokeConn(['completed'], { createError: apiError });
      let err;
      try { await cmc.revokeRelationship(conn, { accessId: 'bc-9', scopeStreamId: ':_cmc:apps:practice' }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.REVOKE_FORBIDDEN);
      expect(err.cause).to.equal(apiError);
      expect(conn.calls.map(c => c.method)).to.deep.equal(['events.create']);
      // Any other API error is thrown as is.
      const other = Object.assign(new Error('unknown-referenced-resource'), { innerObject: { id: 'unknown-referenced-resource' } });
      let err2;
      try { await cmc.revokeRelationship(revokeConn([], { createError: other }), { accessId: 'bc-9', scopeStreamId: 'x' }); } catch (e) { err2 = e; }
      expect(err2).to.equal(other);
    });

    it('[LVSYN4] waitForCompletion false resolves right after the write with its status', async function () {
      const conn = revokeConn(['completed']);
      expect(await cmc.leaveMembership(conn, { accessId: 'bc-9', scopeStreamId: ':_cmc:apps:practice', waitForCompletion: false }))
        .to.deep.equal({ revokeEventId: 'rev-9', status: 'pending' });
      expect(conn.calls.map(c => c.method)).to.deep.equal(['events.create']);
    });

    it('[LVSYN5] a revoke that deleted the connection\'s own access (its token refused while waiting) resolves completed', async function () {
      const gone = Object.assign(new Error('invalid token'), { innerObject: { id: 'invalid-access-token' } });
      expect(await cmc.revokeAcceptance(revokeConn(['pending', gone], { createdBy: 'self' }), { accessId: 'self', scopeStreamId: ':_cmc:apps:x', ...FAST }))
        .to.deep.equal({ revokeEventId: 'rev-9', status: 'completed' });
      // the author may carry a caller id, an access id a serial
      expect(await cmc.revokeAcceptance(revokeConn([gone], { createdBy: 'self:2 my-caller' }), { accessId: 'self', scopeStreamId: ':_cmc:apps:x', ...FAST }))
        .to.deep.equal({ revokeEventId: 'rev-9', status: 'completed' });
      // Another read error is thrown as is.
      const boom = Object.assign(new Error('boom'), { innerObject: { id: 'unexpected-error' } });
      let err;
      try { await cmc.revokeAcceptance(revokeConn([boom]), { accessId: 'x', scopeStreamId: 'x', ...FAST }); } catch (e) { err = e; }
      expect(err).to.equal(boom);
    });

    it('[LVSYN6] no outcome in time: CmcError cmc-capability-timeout naming the revoke event', async function () {
      let err;
      try { await cmc.revokeRelationship(revokeConn(['pending']), { accessId: 'bc-9', scopeStreamId: 'x', completionTimeoutMs: 20, completionPollIntervalMs: 5 }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_TIMEOUT);
      expect(err.cause).to.deep.equal({ revokeEventId: 'rev-9' });
    });

    it('[LVSYN7] a token refused while waiting on a revoke of ANOTHER access: CmcError cmc-revoke-outcome-unknown, not completed', async function () {
      const gone = Object.assign(new Error('invalid token'), { innerObject: { id: 'invalid-access-token' } });
      for (const createdBy of ['personal-acc', undefined]) {
        const conn = makeStubConnection({
          handlers: {
            'events.create': function (params) { return { event: { id: 'rev-9', createdBy, content: { ...params.content, status: 'pending' } } }; },
            'events.getOne': function () { throw gone; }
          }
        });
        let err;
        try { await cmc.leaveMembership(conn, { accessId: 'bc-9', scopeStreamId: ':_cmc:apps:practice', ...FAST }); } catch (e) { err = e; }
        expect(err, String(createdBy)).to.be.instanceOf(cmc.CmcError);
        expect(err.id).to.equal(cmc.errorIds.REVOKE_OUTCOME_UNKNOWN);
        expect(err.cause).to.deep.equal({ revokeEventId: 'rev-9', error: gone });
      }
    });
  });

  describe('[CMCL1V] invalidateCapability', function () {
    it('[CMCL1VA] looks up capabilityId on trigger + posts invalidate-link', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': function () {
            return { event: { id: 'inv-1', streamIds: [':_cmc:apps:my-app'], content: { capabilityId: 'cap-xyz' } } };
          },
          'events.create': function (params) {
            return { event: { id: 'inv-x', streamIds: params.streamIds, content: params.content } };
          }
        }
      });
      await cmc.invalidateCapability(conn, { inviteEventId: 'inv-1', reason: { en: 'closed' } });
      expect(conn.calls).to.have.length(2);
      expect(conn.calls[1].params.type).to.equal('consent/invalidate-link-cmc');
      expect(conn.calls[1].params.content.capabilityId).to.equal('cap-xyz');
      expect(conn.calls[1].params.streamIds).to.deep.equal([':_cmc:apps:my-app']);
    });

    it('[CMCL1VB] throws when invite event lacks capabilityId', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': function () {
            return { event: { id: 'inv-2', streamIds: [':a'], content: {} } };
          }
        }
      });
      let err = null;
      try {
        await cmc.invalidateCapability(conn, { inviteEventId: 'inv-2' });
      } catch (e) { err = e; }
      expect(err).to.exist;
      expect(err.message).to.match(/capabilityId/);
    });
  });

  describe('[CMCL1S] proposeScopeUpdate', function () {
    const COLLECTOR_STREAM = ':_cmc:apps:my-app:study-A:collectors:alice--pryv-me';

    function proposeConn (finalContent) {
      return makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 's-1', streamIds: params.streamIds, content: params.content } };
          },
          'events.getOne': function () {
            return { event: { id: 's-1', content: finalContent } };
          }
        }
      });
    }

    it('[CMCL1SA] posts consent/scope-request-cmc with newPermissions', async function () {
      const conn = proposeConn({ status: 'completed', remoteEventId: 'remote-s-1' });
      const r = await cmc.proposeScopeUpdate(conn, {
        collectorStreamId: COLLECTOR_STREAM,
        newPermissions: [{ streamId: 'sleep', level: 'read' }],
        message: { en: 'plus sleep please' }
      });
      expect(conn.calls[0].params.type).to.equal('consent/scope-request-cmc');
      expect(conn.calls[0].params.content.newPermissions).to.deep.equal([{ streamId: 'sleep', level: 'read' }]);
      expect(r.scopeRequestEventId).to.equal('s-1');
    });

    it('[CMCL1SB] waits for delivery and returns the request id on the user account', async function () {
      let polls = 0;
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 's-1', streamIds: params.streamIds, content: params.content } };
          },
          'events.getOne': function (params) {
            expect(params.id).to.equal('s-1');
            polls++;
            return { event: { id: 's-1', content: polls < 2 ? { status: 'delivered' } : { status: 'completed', remoteEventId: 'remote-s-1' } } };
          }
        }
      });
      const r = await cmc.proposeScopeUpdate(conn, {
        collectorStreamId: COLLECTOR_STREAM,
        newPermissions: [{ streamId: 'sleep', level: 'read' }],
        deliveryPollIntervalMs: 1
      });
      expect(r.remoteScopeRequestEventId).to.equal('remote-s-1');
      expect(r.status).to.equal('completed');
      expect(polls).to.equal(2);
    });

    it('[CMCL1SC] waitForDelivery:false returns after the write only', async function () {
      const conn = proposeConn({ status: 'completed', remoteEventId: 'never-read' });
      const r = await cmc.proposeScopeUpdate(conn, {
        collectorStreamId: COLLECTOR_STREAM,
        newPermissions: [{ streamId: 'sleep', level: 'read' }],
        waitForDelivery: false
      });
      expect(conn.calls).to.have.length(1);
      expect(r).to.deep.equal({ scopeRequestEventId: 's-1', remoteScopeRequestEventId: null, status: 'pending' });
    });

    it('[CMCL1SE] delivery still pending after the wait: throws with the trigger id to keep watching', async function () {
      const conn = proposeConn({ status: 'delivered' });
      let err;
      try {
        await cmc.proposeScopeUpdate(conn, {
          collectorStreamId: COLLECTOR_STREAM,
          newPermissions: [{ streamId: 'sleep', level: 'read' }],
          deliveryTimeoutMs: 20,
          deliveryPollIntervalMs: 5
        });
      } catch (e) { err = e; }
      expect(err.id).to.equal('cmc-scope-request-delivery-pending');
      expect(err.cause.scopeRequestEventId).to.equal('s-1');
    });

    it('[CMCL1SD] a failed delivery throws CmcError carrying the server reason', async function () {
      const conn = proposeConn({ status: 'failed', failure: { reason: 'cmc-system-counterparty-access-not-found' } });
      let err;
      try {
        await cmc.proposeScopeUpdate(conn, { collectorStreamId: COLLECTOR_STREAM, newPermissions: [{ streamId: 'sleep', level: 'read' }] });
      } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-system-counterparty-access-not-found');
    });
  });

  describe('[CMCL1RN] accept helpers refuse a reserved access name before anything is written', function () {
    const RESERVED = ['cmc-back-channel-alice--pryv-me', 'cmc:my-app:alice@pryv.me', 'cmc-member:my-app:alice@pryv.me'];

    async function expectReserved (promise) {
      let thrown = null;
      try { await promise; } catch (e) { thrown = e; }
      expect(thrown).to.be.instanceOf(cmc.CmcError);
      expect(thrown.id).to.equal(cmc.errorIds.RESERVED_ACCESS_NAME);
    }

    it('[CMCL1RNA] acceptInvite and acceptMembership throw cmc-reserved-access-name, no call made, no offer read', async function () {
      let offerReads = 0;
      const pryvStub = {
        Connection: function () {
          return { apiOne: async function () { offerReads += 1; throw new Error('offer read must not happen'); } };
        }
      };
      for (const accessName of RESERVED) {
        const conn = makeStubConnection({ handlers: {} });
        await expectReserved(cmc.acceptInvite(conn, 'http://127.0.0.1:0/invalid/', {
          scopeStreamId: ':_cmc:apps:test', accessName, pryv: pryvStub
        }));
        await expectReserved(cmc.acceptInvite(conn, 'http://127.0.0.1:0/invalid/', {
          scopeStreamId: ':_cmc:apps:test', accessName, offer: { capabilityState: 'active' }
        }));
        await expectReserved(cmc.acceptMembership(conn, 'http://127.0.0.1:0/invalid/', {
          scopeStreamId: ':_cmc:apps:test', accessName, pryv: pryvStub
        }));
        expect(conn.calls).to.have.length(0);
      }
      expect(offerReads).to.equal(0);
    });

    it('[CMCL1RNB] requestAcceptUrl throws cmc-reserved-access-name; another name passes', function () {
      const base = {
        authUrl: 'https://access.pryv.me/access/v3/cmc-accept',
        pryvApi: 'https://reg.pryv.me/',
        capabilityUrl: 'https://AbCdEf@example.com/',
        scopeStreamId: ':_cmc:apps:my-app'
      };
      for (const accessName of RESERVED) {
        let thrown = null;
        try { cmc.requestAcceptUrl(Object.assign({}, base, { accessName })); } catch (e) { thrown = e; }
        expect(thrown).to.be.instanceOf(cmc.CmcError);
        expect(thrown.id).to.equal(cmc.errorIds.RESERVED_ACCESS_NAME);
      }
      const u = new URL(cmc.requestAcceptUrl(Object.assign({}, base, { accessName: 'cmc:my-app:alice' })));
      expect(u.searchParams.get('accessName')).to.equal('cmc:my-app:alice');
    });

    it('[CMCL1RNC] acceptInvite sends a name of another shape as given', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'acc-rn', streamIds: params.streamIds, content: { status: 'pending' } } };
          }
        }
      });
      await cmc.acceptInvite(conn, 'http://127.0.0.1:0/invalid/', {
        scopeStreamId: ':_cmc:apps:test', accessName: 'my-app-grant', waitForCompletion: false, pryv: offlinePryvOfferReadFails()
      });
      expect(conn.calls[0].params.content.accessName).to.equal('my-app-grant');
    });
  });

  describe('[CMCL1A] acceptInvite + refuseInvite', function () {
    it('[CMCL1AA] waitForCompletion:false returns immediately as pending', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'acc-1', streamIds: params.streamIds, content: { status: 'pending' } } };
          }
        }
      });
      const r = await cmc.acceptInvite(conn, 'http://127.0.0.1:0/invalid/', {
        scopeStreamId: ':_cmc:apps:test', waitForCompletion: false, pryv: offlinePryvOfferReadFails()
      });
      expect(r.acceptEventId).to.equal('acc-1');
      expect(r.dataGrantAccessId).to.equal(null);
      expect(r.status).to.equal('pending');
      expect(r.counterparty).to.deep.equal({ username: null, host: null, displayName: undefined });
      // 1 events.create. (The offer read happens on a separate, stubbed
      // capability connection and fails silently.)
      expect(conn.calls).to.have.length(1);
    });

    it('[CMCL1AB] waitForCompletion polls until status=completed', async function () {
      // acceptInvite reads the OFFER (via a new pryv.Connection on the
      // capability URL) to derive counterparty identity. With a stub
      // capability URL the offer read fails silently → counterparty
      // defaults to nulls. dataGrantAccessId + features come from the
      // trigger event.
      let pollCount = 0;
      const conn = makeStubConnection({
        handlers: {
          'events.create': function () {
            return { event: { id: 'acc-2', content: { status: 'pending' } } };
          },
          'events.getOne': function () {
            pollCount += 1;
            if (pollCount < 2) return { event: { id: 'acc-2', content: { status: 'pending' } } };
            return {
              event: {
                id: 'acc-2',
                content: {
                  status: 'completed',
                  dataGrantAccessId: 'dg-1',
                  features: { chat: true }
                }
              }
            };
          }
        }
      });
      const r = await cmc.acceptInvite(conn, 'http://127.0.0.1:0/invalid/', {
        scopeStreamId: ':_cmc:apps:test', completionPollIntervalMs: 5, completionTimeoutMs: 1000, pryv: offlinePryvOfferReadFails()
      });
      expect(r.acceptEventId).to.equal('acc-2');
      expect(r.dataGrantAccessId).to.equal('dg-1');
      expect(r.counterparty).to.deep.equal({ username: null, host: null, displayName: undefined });
      expect(r.features).to.deep.equal({ chat: true });
    });

    it('[CMCL1AC] throws CmcError with errorIds reason on status=failed', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function () {
            return { event: { id: 'acc-3', content: { status: 'pending' } } };
          },
          'events.getOne': function () {
            return { event: { id: 'acc-3', content: { status: 'failed', failure: { reason: 'cmc-capability-consumed' } } } };
          }
        }
      });
      let err = null;
      try {
        await cmc.acceptInvite(conn, 'https://t@x/', {
          scopeStreamId: ':_cmc:apps:test', completionPollIntervalMs: 5, completionTimeoutMs: 1000, pryv: offlinePryvOfferReadFails()
        });
      } catch (e) { err = e; }
      expect(err).to.exist;
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_CONSUMED);
    });

    it('[CMCL1AD] refuseInvite posts consent/refuse-cmc', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'rf-1', streamIds: params.streamIds, content: params.content } };
          }
        }
      });
      const r = await cmc.refuseInvite(conn, 'https://t@x/', {
        scopeStreamId: ':_cmc:apps:test', reason: { en: 'no' }, pryv: offlinePryvOfferReadFails()
      });
      expect(conn.calls[0].params.type).to.equal('consent/refuse-cmc');
      expect(r.refuseEventId).to.equal('rf-1');
    });
  });

  describe('[CMCL1AP] accept pre-checks the capability state read with the offer', function () {
    /**
     * A `pryv` module whose capability connection reads one offer and
     * answers access-info with `accessInfo` (an Error to make it fail).
     */
    function fakePryvWithCapability (accessInfo, offerContent) {
      const stub = {
        apiOne: async function (method, _params, expectedKey) {
          if (method === 'events.get') {
            return { events: [{ id: 'offer-1', content: offerContent || { request: { permissions: [] } } }] }[expectedKey];
          }
          throw new Error('unexpected method: ' + method);
        },
        service: { info: async () => ({ api: 'https://{username}.example.com/' }) },
        accessInfo: async () => {
          if (accessInfo instanceof Error) throw accessInfo;
          return accessInfo;
        }
      };
      return {
        Connection: function () { return stub; },
        utils: { decomposeAPIEndpoint: () => ({ username: 'doctor', host: 'example.com' }) }
      };
    }
    function capabilityAccess (state) {
      return { user: { username: 'doctor' }, clientData: { cmc: { kind: 'capability', capability: { mode: 'single-use', state } } } };
    }
    function acceptConn () {
      return makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'acc-p', streamIds: params.streamIds, content: { status: 'pending' } } };
          }
        }
      });
    }
    async function acceptError (promise) {
      try {
        await promise;
      } catch (e) {
        return e;
      }
      return null;
    }

    it('[CMCL1AP1] readOffer returns the capability state from access-info', async function () {
      const offer = await cmc.readOffer('https://c@x/', { pryv: fakePryvWithCapability(capabilityAccess('consumed')) });
      expect(offer.capabilityState).to.equal('consumed');
      expect(offer.requester.username).to.equal('doctor');
      const open = await cmc.readOffer('https://c@x/', { pryv: fakePryvWithCapability(capabilityAccess('open')) });
      expect(open.capabilityState).to.equal('open');
    });

    it('[CMCL1AP2] readOffer returns capabilityState null when access-info fails or carries no state', async function () {
      const failed = await cmc.readOffer('https://c@x/', { pryv: fakePryvWithCapability(new Error('boom')) });
      expect(failed.capabilityState).to.equal(null);
      const bare = await cmc.readOffer('https://c@x/', { pryv: fakePryvWithCapability({ user: { username: 'doctor' } }) });
      expect(bare.capabilityState).to.equal(null);
    });

    it('[CMCL1AP3] a consumed capability throws cmc-capability-consumed and writes no trigger', async function () {
      const conn = acceptConn();
      const err = await acceptError(cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:test', pryv: fakePryvWithCapability(capabilityAccess('consumed'))
      }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_CONSUMED);
      expect(conn.calls.filter((c) => c.method === 'events.create')).to.have.length(0);
    });

    it('[CMCL1AP4] an invalidated capability throws cmc-capability-invalidated and writes no trigger', async function () {
      const conn = acceptConn();
      const err = await acceptError(cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:test', pryv: fakePryvWithCapability(capabilityAccess('invalidated'))
      }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_INVALIDATED);
      expect(conn.calls.filter((c) => c.method === 'events.create')).to.have.length(0);
    });

    it('[CMCL1AP5] an open capability writes the trigger as before', async function () {
      const conn = acceptConn();
      const r = await cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:test', waitForCompletion: false, pryv: fakePryvWithCapability(capabilityAccess('open'))
      });
      expect(r.acceptEventId).to.equal('acc-p');
      expect(r.counterparty.username).to.equal('doctor');
      expect(conn.calls.filter((c) => c.method === 'events.create')).to.have.length(1);
    });

    it('[CMCL1AP6] an unreadable state (access-info fails) still writes the trigger: the server decides', async function () {
      const conn = acceptConn();
      const r = await cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:test', waitForCompletion: false, pryv: fakePryvWithCapability(new Error('boom'))
      });
      expect(r.acceptEventId).to.equal('acc-p');
      expect(conn.calls.filter((c) => c.method === 'events.create')).to.have.length(1);
    });

    it('[CMCL1AP7] acceptMembership on a consumed capability throws cmc-capability-consumed and writes no trigger', async function () {
      const conn = acceptConn();
      const err = await acceptError(cmc.acceptMembership(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:practice',
        pryv: fakePryvWithCapability(capabilityAccess('consumed'), { request: { permissions: [], membership: true } })
      }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_CONSUMED);
      expect(conn.calls.filter((c) => c.method === 'events.create')).to.have.length(0);
    });

    it('[CMCL1AP8] acceptMembership reports the capability state before checking grantedScopes', async function () {
      const conn = acceptConn();
      const err = await acceptError(cmc.acceptMembership(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:practice',
        grantedScopes: [':_cmc:apps:practice:not-requested'],
        pryv: fakePryvWithCapability(capabilityAccess('invalidated'), { request: { permissions: [], membership: true } })
      }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_INVALIDATED);
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCL1AP9] refuseInvite on a consumed capability throws cmc-capability-consumed and writes nothing', async function () {
      const conn = acceptConn();
      const err = await acceptError(cmc.refuseInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:test', pryv: fakePryvWithCapability(capabilityAccess('consumed'))
      }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_CONSUMED);
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCL1AP10] refuseInvite on an invalidated capability throws cmc-capability-invalidated and writes nothing', async function () {
      const conn = acceptConn();
      const err = await acceptError(cmc.refuseInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:test', pryv: fakePryvWithCapability(capabilityAccess('invalidated'))
      }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_INVALIDATED);
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCL1AP11] declineMembership on a consumed capability throws cmc-capability-consumed and writes nothing', async function () {
      const conn = acceptConn();
      const err = await acceptError(cmc.declineMembership(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:practice',
        pryv: fakePryvWithCapability(capabilityAccess('consumed'), { request: { permissions: [], membership: true } })
      }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.CAPABILITY_CONSUMED);
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCL1AP12] refuseInvite writes the refusal when the state is open or the offer cannot be read', async function () {
      for (const accessInfo of [capabilityAccess('open'), new Error('boom')]) {
        const conn = acceptConn();
        const r = await cmc.refuseInvite(conn, 'https://c@x/', {
          scopeStreamId: ':_cmc:apps:test', pryv: fakePryvWithCapability(accessInfo)
        });
        expect(r.refuseEventId).to.equal('acc-p');
        expect(conn.calls.map((c) => c.params.type)).to.deep.equal(['consent/refuse-cmc']);
      }
      const failingPryv = { Connection: function () { return { apiOne: async () => { throw new Error('offer read failed'); } }; } };
      const conn = acceptConn();
      const r = await cmc.refuseInvite(conn, 'https://c@x/', { scopeStreamId: ':_cmc:apps:test', pryv: failingPryv });
      expect(r.refuseEventId).to.equal('acc-p');
    });
  });

  describe('[CMCL1C] cross-direction: chat / system / ack', function () {
    let conn;
    beforeEach(function () {
      conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'mk-' + conn.calls.length, streamIds: params.streamIds, content: params.content } };
          }
        }
      });
    });

    it('[CMCL1CA] sendChat posts message/chat-cmc to the chats stream', async function () {
      const r = await cmc.sendChat(conn, {
        scopeStreamId: ':_cmc:apps:my-app:study-A',
        peerSlug: 'alice--pryv-me',
        content: 'hello'
      });
      expect(conn.calls[0].params.streamIds).to.deep.equal([':_cmc:apps:my-app:study-A:chats:alice--pryv-me']);
      expect(conn.calls[0].params.type).to.equal('message/chat-cmc');
      expect(conn.calls[0].params.content).to.deep.equal({ content: 'hello' });
      expect(r.chatEventId).to.exist;
    });

    it('[CMCL1CB] sendSystemAlert posts notification/alert-cmc to the collectors stream', async function () {
      await cmc.sendSystemAlert(conn, {
        scopeStreamId: ':_cmc:apps:my-app',
        peerSlug: 'alice--pryv-me',
        level: 'warning',
        title: { en: 'T' },
        body: { en: 'B' },
        ackRequired: true,
        ackId: 'a-1'
      });
      expect(conn.calls[0].params.streamIds).to.deep.equal([':_cmc:apps:my-app:collectors:alice--pryv-me']);
      expect(conn.calls[0].params.type).to.equal('notification/alert-cmc');
      expect(conn.calls[0].params.content.level).to.equal('warning');
      expect(conn.calls[0].params.content.ackId).to.equal('a-1');
    });

    it('[CMCL1CC] sendSystemAck posts notification/ack-cmc with alertEventId+ackId', async function () {
      await cmc.sendSystemAck(conn, {
        scopeStreamId: ':_cmc:apps:my-app',
        peerSlug: 'alice--pryv-me',
        alertEventId: 'al-1',
        ackId: 'a-1'
      });
      expect(conn.calls[0].params.type).to.equal('notification/ack-cmc');
      expect(conn.calls[0].params.content).to.deep.equal({ alertEventId: 'al-1', ackId: 'a-1' });
    });
  });

  describe('[CMCL1U] acceptScopeUpdate / refuseScopeUpdate', function () {
    const REQUEST_STREAM = ':_cmc:apps:p:i:collectors:doctor--example-com';
    const STEPS = [{ streamId: 'steps', level: 'read' }];

    // events.getOne answers the request lookup ('sr-*') and the trigger poll ('up-*').
    function scopeConn (triggerContent) {
      return makeStubConnection({
        handlers: {
          'events.getOne': function (params) {
            if (params.id.startsWith('sr-')) return { event: { id: params.id, streamIds: [REQUEST_STREAM] } };
            return { event: { id: params.id, content: triggerContent } };
          },
          'events.create': function (params) {
            return { event: { id: 'up-1', streamIds: params.streamIds, content: params.content } };
          }
        }
      });
    }

    async function rejection (promise) {
      try { await promise; } catch (e) { return e; }
      throw new Error('expected a rejection');
    }

    it('[CMCL1UA] acceptScopeUpdate posts accept:true and resolves with what the server applied', async function () {
      const conn = scopeConn({ status: 'completed', applied: true, accessId: 'abc', accessRef: 'abc:3', newPermissions: STEPS });
      const r = await cmc.acceptScopeUpdate(conn, 'sr-1');
      expect(r.dataGrantAccessRef).to.equal('abc:3');
      expect((await cmc.acceptScopeUpdate(scopeConn({ status: 'completed', applied: true, accessId: 'abc', newPermissions: STEPS }), 'sr-1')).dataGrantAccessRef).to.equal(null);
      expect(conn.calls[1].method).to.equal('events.create');
      expect(conn.calls[1].params.streamIds).to.deep.equal([REQUEST_STREAM]);
      expect(conn.calls[1].params.type).to.equal('consent/scope-update-cmc');
      expect(conn.calls[1].params.content).to.deep.equal({ scopeRequestEventId: 'sr-1', accept: true });
      expect(r.updateAcceptEventId).to.equal('up-1');
      expect(r.dataGrantAccessId).to.equal('abc');
      expect(r.newDataGrantAccessId).to.equal('abc');
      expect(r.newPermissions).to.deep.equal(STEPS);
      expect(r.status).to.equal('completed');
      expect(r.peerNotified).to.equal(true);
    });

    it('[CMCL1UB] refuseScopeUpdate posts accept:false and waits; a rejected refusal throws', async function () {
      const conn = scopeConn({ status: 'completed', applied: false });
      const r = await cmc.refuseScopeUpdate(conn, 'sr-2', { scopeStreamId: ':a' });
      expect(conn.calls[0].params.content.accept).to.equal(false);
      expect(r.updateRefuseEventId).to.equal('up-1');
      expect(r.status).to.equal('completed');
      const failed = scopeConn({ status: 'failed', failure: { reason: 'cmc-scope-request-not-from-peer' } });
      const err = await rejection(cmc.refuseScopeUpdate(failed, 'sr-2', { scopeStreamId: ':a' }));
      expect(err.id).to.equal('cmc-scope-request-not-from-peer');
    });

    it('[CMCL1UC] a failed answer that applied nothing throws CmcError with the server reason', async function () {
      const conn = scopeConn({ status: 'failed', failure: { reason: 'cmc-scope-request-not-found' } });
      const err = await rejection(cmc.acceptScopeUpdate(conn, 'sr-1'));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.SCOPE_REQUEST_NOT_FOUND);
    });

    it('[CMCL1UD] applied but the collector not reached: resolves with peerNotified false', async function () {
      const conn = scopeConn({
        status: 'failed', applied: true, accessId: 'abc', newPermissions: STEPS, failure: { reason: 'cmc-handler-delivery-failed' }
      });
      const r = await cmc.acceptScopeUpdate(conn, 'sr-1');
      expect(r.dataGrantAccessId).to.equal('abc');
      expect(r.peerNotified).to.equal(false);
      expect(r.deliveryFailure.reason).to.equal('cmc-handler-delivery-failed');
    });

    it('[CMCL1UE] completed without applied (older server) throws cmc-scope-update-not-applied', async function () {
      const conn = scopeConn({ status: 'completed' });
      const err = await rejection(cmc.acceptScopeUpdate(conn, 'sr-1'));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-scope-update-not-applied');
    });

    const FAST = { completionTimeoutMs: 20, completionPollIntervalMs: 5 };

    it('[CMCL1UG] wait timed out but the server recorded the change: resolves with peerNotified false', async function () {
      const conn = scopeConn({ status: 'delivered', applied: true, accessId: 'abc', newPermissions: STEPS });
      const r = await cmc.acceptScopeUpdate(conn, 'sr-1', FAST);
      expect(r.dataGrantAccessId).to.equal('abc');
      expect(r.status).to.equal('delivered');
      expect(r.peerNotified).to.equal(false);
    });

    it('[CMCL1UH] wait timed out with no recorded outcome: throws outcome-unknown, not a failure', async function () {
      const conn = scopeConn({ status: 'delivered' });
      const err = await rejection(cmc.acceptScopeUpdate(conn, 'sr-1', FAST));
      expect(err.id).to.equal('cmc-scope-update-outcome-unknown');
      expect(err.cause).to.deep.equal({ updateEventId: 'up-1', lastStatus: 'delivered' });
    });

    it('[CMCL1UI] a refusal recorded but not delivered resolves with peerNotified false', async function () {
      const conn = scopeConn({ status: 'failed', applied: false, failure: { reason: 'cmc-handler-delivery-failed' } });
      const r = await cmc.refuseScopeUpdate(conn, 'sr-2', { scopeStreamId: ':a' });
      expect(r.peerNotified).to.equal(false);
      expect(r.deliveryFailure.reason).to.equal('cmc-handler-delivery-failed');
    });

    it('[CMCL1UJ] the default wait exceeds the core delivery budget (15 s)', async function () {
      // Still `delivered` at 14 s, then a real failure: a wait shorter than the
      // delivery budget would time out first and report outcome-unknown instead.
      const realNow = Date.now;
      let offset = 0;
      Date.now = function () { return realNow() + offset; };
      try {
        let polls = 0;
        const conn = makeStubConnection({
          handlers: {
            'events.getOne': function (params) {
              if (params.id.startsWith('sr-')) return { event: { id: params.id, streamIds: [REQUEST_STREAM] } };
              polls++;
              offset = polls * 7000; // each poll jumps the clock 7 s
              return { event: { id: params.id, content: polls < 3 ? { status: 'delivered' } : { status: 'failed', failure: { reason: 'cmc-scope-request-expired' } } } };
            },
            'events.create': function (params) { return { event: { id: 'up-1', streamIds: params.streamIds, content: params.content } }; }
          }
        });
        const err = await rejection(cmc.acceptScopeUpdate(conn, 'sr-1', { completionPollIntervalMs: 1 }));
        expect(err.id).to.equal('cmc-scope-request-expired');
      } finally {
        Date.now = realNow;
      }
    });

    it('[CMCL1UF] waitForCompletion:false returns right after the write', async function () {
      const conn = scopeConn({ status: 'completed', applied: true });
      const r = await cmc.acceptScopeUpdate(conn, 'sr-1', { scopeStreamId: REQUEST_STREAM, waitForCompletion: false });
      expect(conn.calls).to.have.length(1);
      expect(r).to.deep.equal({ updateAcceptEventId: 'up-1', status: 'pending' });
    });
  });

  describe('[CMCL1N] listAcceptedRelationships', function () {
    it('[CMCL1NA] maps consent/accept-cmc events to RelationshipRecord', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function (params) {
            expect(params.types).to.deep.equal(['consent/accept-cmc']);
            return {
              events: [{
                id: 'acc-1',
                streamIds: [':_cmc:apps:patient:incoming'],
                time: 1234,
                content: {
                  from: { username: 'doctor', host: 'example.com' },
                  dataGrantAccessId: 'dg-1',
                  backChannelAccessId: 'bc-1',
                  features: { chat: true, system: false }
                }
              }]
            };
          }
        }
      });
      const r = await cmc.listAcceptedRelationships(conn);
      expect(r).to.have.length(1);
      expect(r[0].dataGrantAccessId).to.equal('dg-1');
      expect(r[0].counterparty.username).to.equal('doctor');
    });
  });

  describe('[CMCL1NW] listAcceptedRelationships and ended relationships (content.withdrawal)', function () {
    const WITHDRAWAL = { at: 1759600000, by: 'accesses.delete', accessId: 'dg-2' };
    const DETACHED = { at: 1759600100, by: 'delegation-detach', relId: 'rel-1' };
    function stubWithEnded () {
      return makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [
                { id: 'acc-active', streamIds: [':_cmc:apps:my-app'], content: { from: { username: 'a', host: 'pryv.me' }, dataGrantAccessId: 'dg-1' } },
                { id: 'acc-ended', streamIds: [':_cmc:apps:my-app'], content: { from: { username: 'b', host: 'pryv.me' }, dataGrantAccessId: 'dg-2', withdrawal: WITHDRAWAL } },
                { id: 'acc-detached', streamIds: [':_cmc:apps:my-app'], content: { from: { username: 'c', host: 'pryv.me' }, dataGrantAccessId: 'dg-3', withdrawal: DETACHED } },
                { id: 'acc-no-content', streamIds: [':_cmc:apps:my-app'] }
              ]
            };
          }
        }
      });
    }

    it('[CMCL1NW1] leaves out accept events carrying a withdrawal by default', async function () {
      const conn = stubWithEnded();
      const r = await cmc.listAcceptedRelationships(conn);
      expect(r.map((x) => x.acceptEventId)).to.deep.equal(['acc-active', 'acc-no-content']);
      expect(r[0].withdrawal).to.equal(null);
      // the filter is local: the query is unchanged
      expect(conn.calls[0].params).to.deep.equal({ streams: [':_cmc:apps'], types: ['consent/accept-cmc'], limit: 1000 });
    });

    it('[CMCL1NW2] includeWithdrawn: true lists them with the withdrawal record', async function () {
      const r = await cmc.listAcceptedRelationships(stubWithEnded(), { includeWithdrawn: true });
      expect(r.map((x) => x.acceptEventId)).to.deep.equal(['acc-active', 'acc-ended', 'acc-detached', 'acc-no-content']);
      expect(r[0].withdrawal).to.equal(null);
      expect(r[1].withdrawal).to.deep.equal(WITHDRAWAL);
      expect(r[2].withdrawal).to.deep.equal(DETACHED);
      expect(r[3].withdrawal).to.equal(null);
    });

    it('[CMCL1NW3] includeWithdrawn: false behaves as the default', async function () {
      const r = await cmc.listAcceptedRelationships(stubWithEnded(), { includeWithdrawn: false });
      expect(r.map((x) => x.acceptEventId)).to.deep.equal(['acc-active', 'acc-no-content']);
    });
  });

  describe('[CMCL1NF] listAcceptedRelationships and failed accept triggers', function () {
    const FAILED = { status: 'failed', failure: { reason: 'cmc-capability-consumed' } };
    /** Serves `all` sorted as given, honouring `skip` / `limit`. */
    function stubWithEvents (all) {
      return makeStubConnection({
        handlers: {
          'events.get': function (params) {
            const skip = params.skip || 0;
            return { events: all.slice(skip, skip + params.limit) };
          }
        }
      });
    }

    it('[CMCL1NF1] leaves out failed triggers, also with includeWithdrawn', async function () {
      const all = [
        { id: 'acc-failed', streamIds: [':_cmc:apps:my-app'], content: FAILED },
        { id: 'acc-ok', streamIds: [':_cmc:apps:my-app'], content: { status: 'completed', dataGrantAccessId: 'dg-1' } },
        { id: 'acc-ended', streamIds: [':_cmc:apps:my-app'], content: { status: 'completed', withdrawal: { at: 1, by: 'accesses.delete' } } }
      ];
      const r = await cmc.listAcceptedRelationships(stubWithEvents(all));
      expect(r.map((x) => x.acceptEventId)).to.deep.equal(['acc-ok']);
      const withEnded = await cmc.listAcceptedRelationships(stubWithEvents(all), { includeWithdrawn: true });
      expect(withEnded.map((x) => x.acceptEventId)).to.deep.equal(['acc-ok', 'acc-ended']);
    });

    it('[CMCL1NF2] failed triggers do not crowd real relationships out of `limit`: further pages are read', async function () {
      const all = [];
      for (let i = 0; i < 150; i++) all.push({ id: 'acc-failed-' + i, streamIds: [':_cmc:apps:my-app'], content: FAILED });
      all.push({ id: 'acc-ok-1', streamIds: [':_cmc:apps:my-app'], content: { status: 'completed' } });
      all.push({ id: 'acc-ok-2', streamIds: [':_cmc:apps:my-app'], content: { status: 'completed' } });
      all.push({ id: 'acc-ok-3', streamIds: [':_cmc:apps:my-app'], content: { status: 'completed' } });
      const conn = stubWithEvents(all);
      const r = await cmc.listAcceptedRelationships(conn, { limit: 2 });
      expect(r.map((x) => x.acceptEventId)).to.deep.equal(['acc-ok-1', 'acc-ok-2']);
      // pages of at least 100 events, whatever the (smaller) limit
      expect(conn.calls.map((c) => c.params.skip)).to.deep.equal([undefined, 100]);
      expect(conn.calls.every((c) => c.params.limit === 100)).to.equal(true);
    });

    it('[CMCL1NF4] a limit above 100 is the page size', async function () {
      const all = [];
      for (let i = 0; i < 250; i++) all.push({ id: 'acc-failed-' + i, streamIds: [':_cmc:apps:my-app'], content: FAILED });
      all.push({ id: 'acc-ok-1', streamIds: [':_cmc:apps:my-app'], content: { status: 'completed' } });
      const conn = stubWithEvents(all);
      const r = await cmc.listAcceptedRelationships(conn, { limit: 200 });
      expect(r.map((x) => x.acceptEventId)).to.deep.equal(['acc-ok-1']);
      expect(conn.calls.map((c) => c.params.skip)).to.deep.equal([undefined, 200]);
      expect(conn.calls.every((c) => c.params.limit === 200)).to.equal(true);
    });

    it('[CMCL1NF3] stops reading when a page comes back short', async function () {
      const all = [
        { id: 'acc-failed', streamIds: [':_cmc:apps:my-app'], content: FAILED },
        { id: 'acc-ok', streamIds: [':_cmc:apps:my-app'], content: { status: 'completed' } }
      ];
      const conn = stubWithEvents(all);
      const r = await cmc.listAcceptedRelationships(conn, { limit: 5 });
      expect(r.map((x) => x.acceptEventId)).to.deep.equal(['acc-ok']);
      expect(conn.calls).to.have.length(1);
    });
  });

  describe('[CMCL1Z] observation scopes', function () {
    it('[CMCL1ZA] inbox returns :_cmc:inbox stream scope', function () {
      expect(cmc.scopes.inbox()).to.deep.equal({ streams: [':_cmc:inbox'] });
    });

    it('[CMCL1ZB] chats with appCode only watches the chats parent', function () {
      expect(cmc.scopes.chats({ appCode: 'my-app' })).to.deep.equal({
        streams: [':_cmc:apps:my-app:chats']
      });
    });

    it('[CMCL1ZC] chats with peerSlug narrows to one counterparty stream', function () {
      expect(cmc.scopes.chats({ appCode: 'my-app', peerSlug: 'alice--pryv-me' })).to.deep.equal({
        streams: [':_cmc:apps:my-app:chats:alice--pryv-me']
      });
    });

    it('[CMCL1ZD] collectors symmetrically returns the collectors stream', function () {
      expect(cmc.scopes.collectors({ appCode: 'my-app', peerSlug: 'alice--pryv-me' })).to.deep.equal({
        streams: [':_cmc:apps:my-app:collectors:alice--pryv-me']
      });
    });

    it('[CMCL1ZE] chats/collectors throw without appCode or scopeStreamId', function () {
      expect(() => cmc.scopes.chats({})).to.throw();
      expect(() => cmc.scopes.collectors({})).to.throw();
    });
  });

  // ------------------------------------------------------------
  // J3–J10 wire-shape contract tests.
  //
  // J1 + J2 covered by [CMCL1OA] (readOffer) + [CMCXE] (errorIds catalogue).
  // J3-J10 fill the remaining contract slots so a release-blocking
  // regression in any of these wire shapes surfaces as a unit-test
  // failure rather than a deploy-validation surprise.
  // ------------------------------------------------------------

  describe('[CMCL1OB] J3 listInvites wire-shape', function () {
    it('[CMCL1OB1] calls events.get with `streams` (NOT `streamIds`)', async function () {
      // api-server schema rejects `streamIds` on events.get with
      // OBJECT_ADDITIONAL_PROPERTIES; a regression to streamIds breaks
      // every listInvites caller silently against fresh deploys.
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () { return { events: [] }; }
        }
      });
      await cmc.listInvites(conn, { scopeStreamId: ':_cmc:apps:my-app' });
      const c = conn.calls[0];
      expect(c.method).to.equal('events.get');
      expect(c.params).to.have.property('streams');
      expect(c.params).to.not.have.property('streamIds');
      expect(c.params.streams).to.deep.equal([':_cmc:apps:my-app']);
      expect(c.params.types).to.deep.equal(['consent/request-cmc']);
    });
  });

  describe('[CMCL1OC] J4 listAcceptedRelationships counterparty mapping', function () {
    it('[CMCL1OC1] maps counterparty from content.from when present', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [{
                id: 'evt-1',
                streamIds: [':_cmc:apps:my-app'],
                content: {
                  from: { username: 'alice', host: 'pryv.me' },
                  acceptedBy: { apiEndpoint: 'https://abc@alice.pryv.me/' },
                  dataGrantAccessId: 'dg-1'
                }
              }]
            };
          }
        }
      });
      const r = await cmc.listAcceptedRelationships(conn);
      expect(r).to.have.length(1);
      expect(r[0].counterparty).to.deep.equal({ username: 'alice', host: 'pryv.me' });
      expect(r[0].dataGrantAccessId).to.equal('dg-1');
    });

    it('[CMCL1OC2] falls back to content.acceptedBy when content.from absent', async function () {
      // Pre-PR-72 / pre-Phase-1.1 events on existing deploys don't
      // carry `from` yet. Mapper must still expose something so the
      // SDK doesn't break for migrating users.
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [{
                id: 'evt-2',
                streamIds: [':_cmc:apps:my-app'],
                content: { acceptedBy: { apiEndpoint: 'https://abc@alice.pryv.me/' } }
              }]
            };
          }
        }
      });
      const r = await cmc.listAcceptedRelationships(conn);
      expect(r[0].counterparty).to.deep.equal({ apiEndpoint: 'https://abc@alice.pryv.me/' });
    });

    it('[CMCL1OC3] counterparty is null when both absent', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return { events: [{ id: 'evt-3', streamIds: [':_cmc:apps:my-app'], content: {} }] };
          }
        }
      });
      const r = await cmc.listAcceptedRelationships(conn);
      expect(r[0].counterparty).to.equal(null);
    });
  });

  describe('[CMCL1OD] J5 waitForAccept sinceTime filter', function () {
    it('[CMCL1OD1] skips events with ev.time < sinceTime', async function () {
      // A late call should skip the stale arrival (time=100) and
      // succeed on the fresh one (time=200) without timing out.
      const events = [
        { id: 'old', time: 100, content: { from: { username: 'alice', host: 'pryv.me' } } },
        { id: 'new', time: 200, content: { from: { username: 'alice', host: 'pryv.me' }, grantedAccess: { apiEndpoint: 'https://t@x/' } } }
      ];
      const conn = makeStubConnection({
        handlers: { 'events.get': function () { return { events }; } }
      });
      const r = await cmc.waitForAccept(conn, {
        fromUsername: 'alice', sinceTime: 150, timeoutMs: 1000, intervalMs: 10
      });
      expect(r.acceptInboxEventId).to.equal('new');
      expect(r.grantedAccessApiEndpoint).to.equal('https://t@x/');
    });

    it('[CMCL1OD2] sinceTime DOES NOT filter when ev.time is missing (defensive)', async function () {
      // Pre-stamping events have no `time` — sinceTime should not
      // accidentally drop them (caller would observe a phantom timeout).
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [{ id: 'no-time', content: { from: { username: 'alice', host: 'pryv.me' }, grantedAccess: { apiEndpoint: 'https://t@y/' } } }]
            };
          }
        }
      });
      const r = await cmc.waitForAccept(conn, {
        fromUsername: 'alice', sinceTime: 1000, timeoutMs: 1000, intervalMs: 10
      });
      expect(r.acceptInboxEventId).to.equal('no-time');
    });
  });

  describe('[CMCL1OG] J7 acceptInvite rejects without scopeStreamId', function () {
    it('[CMCL1OG1] throws when scopeStreamId is missing', async function () {
      const conn = makeStubConnection({ handlers: {} });
      let err = null;
      try {
        await cmc.acceptInvite(conn, 'https://t@x/', {});
      } catch (e) { err = e; }
      expect(err).to.not.equal(null);
      expect(String(err.message)).to.match(/scopeStreamId/);
    });

    it('[CMCL1OG2] throws when opts is omitted entirely', async function () {
      const conn = makeStubConnection({ handlers: {} });
      let err = null;
      try {
        await cmc.acceptInvite(conn, 'https://t@x/');
      } catch (e) { err = e; }
      expect(err).to.not.equal(null);
      expect(String(err.message)).to.match(/scopeStreamId/);
    });
  });

  describe('[CMCL1OF] J6 features-negotiation contract', function () {
    // README contract: both `chat` + `systemMessaging` default to true
    // when omitted; explicit false on either is binding both sides.
    //
    // Bug history (2026-05-21, HDS implementer report on
    // open-pryv.io@04bb2c1 + @pryv/cmc@1.1.0):
    //   - SDK acceptInvite never wrote content.features (offerFeatures
    //     computed at line ~674 was unused).
    //   - Plugin handleAccept read triggerEvent.content.extra instead of
    //     content.features (extra is the user-supplied pass-through,
    //     reserved for HDS-specific opts).
    //   - listAcceptedRelationships mapper defaulted to
    //     { chat: false, system: false } (contradicts README) and used
    //     `system` instead of `systemMessaging` (inconsistent with the
    //     contract everywhere else).
    // Together these defaulted the patient-side relationship to all-false
    // even when the offer specified default-true. These contract tests
    // pin each fix so regressions surface at unit-test time.

    function fakePryvWithApiOne (apiOneFn) {
      const stub = {
        apiOne: apiOneFn,
        service: { info: async () => { throw new Error('not stubbed'); } },
        accessInfo: async () => { throw new Error('not stubbed'); }
      };
      return {
        Connection: function () { return stub; },
        utils: { decomposeAPIEndpoint: () => ({ username: null, host: '' }) }
      };
    }

    it('[CMCL1OF1] acceptInvite defaults content.features to {chat:true, systemMessaging:true} when offer omits features', async function () {
      const fakePryv = fakePryvWithApiOne(async function (method, _params, expectedKey) {
        if (method === 'events.get') {
          // Offer event with NO features field — must default to true on both.
          return { events: [{ id: 'offer-1', content: { request: { permissions: [], consent: { en: 'ok' } } } }] }[expectedKey];
        }
        throw new Error('unexpected method: ' + method);
      });
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'acc-default', streamIds: params.streamIds, content: { status: 'pending' } } };
          }
        }
      });
      await cmc.acceptInvite(conn, 'https://Tok@example.com/', {
        scopeStreamId: ':_cmc:apps:test',
        waitForCompletion: false,
        pryv: fakePryv
      });
      const createCall = conn.calls.find(c => c.method === 'events.create');
      expect(createCall, 'expected events.create on accepter conn').to.exist;
      expect(createCall.params.content).to.have.property('features');
      expect(createCall.params.content.features).to.deep.equal({
        chat: true,
        systemMessaging: true
      });
    });

    it('[CMCL1OF2] acceptInvite preserves explicit false on each key from offer', async function () {
      const fakePryv = fakePryvWithApiOne(async function (method, _params, expectedKey) {
        if (method === 'events.get') {
          return { events: [{ id: 'offer-2', content: { request: { permissions: [], consent: { en: 'ok' }, features: { chat: false, systemMessaging: true } } } }] }[expectedKey];
        }
        throw new Error('unexpected method: ' + method);
      });
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'acc-explicit-false', streamIds: params.streamIds, content: { status: 'pending' } } };
          }
        }
      });
      await cmc.acceptInvite(conn, 'https://Tok@example.com/', {
        scopeStreamId: ':_cmc:apps:test',
        waitForCompletion: false,
        pryv: fakePryv
      });
      const createCall = conn.calls.find(c => c.method === 'events.create');
      expect(createCall.params.content.features).to.deep.equal({
        chat: false,
        systemMessaging: true
      });
    });

    it('[CMCL1OF3] listAcceptedRelationships defaults features to {chat:true, systemMessaging:true} when content.features absent', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [{
                id: 'acc-no-feat',
                streamIds: [':_cmc:apps:test'],
                content: {
                  from: { username: 'alice', host: 'pryv.me' },
                  dataGrantAccessId: 'dg-no-feat'
                  // No `features` field — must default to true on both keys.
                }
              }]
            };
          }
        }
      });
      const r = await cmc.listAcceptedRelationships(conn);
      expect(r).to.have.length(1);
      expect(r[0].features).to.deep.equal({ chat: true, systemMessaging: true });
    });

    it('[CMCL1OF4] listAcceptedRelationships passes through content.features verbatim — including explicit false', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [{
                id: 'acc-explicit',
                streamIds: [':_cmc:apps:test'],
                content: {
                  from: { username: 'alice', host: 'pryv.me' },
                  dataGrantAccessId: 'dg-explicit',
                  features: { chat: true, systemMessaging: false }
                }
              }]
            };
          }
        }
      });
      const r = await cmc.listAcceptedRelationships(conn);
      expect(r[0].features).to.deep.equal({ chat: true, systemMessaging: false });
    });
  });

  describe('[CMCAH] accept hand-off helpers (requestAcceptUrl + requestAccept)', function () {
    const BASE = 'https://access.pryv.me/access/v3/cmc-accept';
    const PRYV_API = 'https://reg.pryv.me/';
    const CAP_URL = 'https://AbCdEf@example.com/';
    const SCOPE = ':_cmc:apps:my-app';

    it('[CMCAH1] requestAcceptUrl builds popup-mode URL with required + optional params', function () {
      const url = cmc.requestAcceptUrl({
        authUrl: BASE,
        pryvApi: PRYV_API,
        capabilityUrl: CAP_URL,
        scopeStreamId: SCOPE,
        accessName: 'my-grant'
      });
      const u = new URL(url);
      expect(u.searchParams.get('capabilityUrl')).to.equal(CAP_URL);
      expect(u.searchParams.get('scopeStreamId')).to.equal(SCOPE);
      expect(u.searchParams.get('pryvApi')).to.equal(PRYV_API);
      expect(u.searchParams.get('accessName')).to.equal('my-grant');
      expect(u.searchParams.get('mode')).to.equal('popup');
      expect(u.searchParams.get('returnUrl')).to.equal(null);
    });

    it('[CMCAH2] requestAcceptUrl switches to redirect mode when returnUrl is provided', function () {
      const url = cmc.requestAcceptUrl({
        authUrl: BASE,
        pryvApi: PRYV_API,
        capabilityUrl: CAP_URL,
        scopeStreamId: SCOPE,
        returnUrl: 'https://app.example.com/accepted'
      });
      const u = new URL(url);
      expect(u.searchParams.get('mode')).to.equal('redirect');
      expect(u.searchParams.get('returnUrl')).to.equal('https://app.example.com/accepted');
    });

    it('[CMCAH3] requestAcceptUrl preserves a pre-existing query string on authUrl', function () {
      const url = cmc.requestAcceptUrl({
        authUrl: BASE + '?lang=en',
        pryvApi: PRYV_API,
        capabilityUrl: CAP_URL,
        scopeStreamId: SCOPE
      });
      expect(url.startsWith(BASE + '?lang=en&')).to.equal(true);
      const u = new URL(url);
      expect(u.searchParams.get('lang')).to.equal('en');
      expect(u.searchParams.get('capabilityUrl')).to.equal(CAP_URL);
    });

    it('[CMCAH9] an authUrl that is not http(s) is refused by both hand-offs, nothing is opened', function () {
      for (const authUrl of ['javascript:alert(1)', 'data:text/html,x']) {
        expect(() => cmc.requestAcceptUrl({ authUrl, pryvApi: PRYV_API, capabilityUrl: CAP_URL, scopeStreamId: SCOPE })).to.throw(/http\(s\)/);
        expect(() => cmc.requestScopeUpdateUrl({ authUrl, pryvApi: PRYV_API, scopeRequestEventId: 'id' })).to.throw(/http\(s\)/);
      }
    });

    it('[CMCAH4] requestAcceptUrl throws when required options are missing', function () {
      expect(() => cmc.requestAcceptUrl({ pryvApi: PRYV_API, capabilityUrl: CAP_URL, scopeStreamId: SCOPE })).to.throw(/authUrl/);
      expect(() => cmc.requestAcceptUrl({ authUrl: BASE, pryvApi: PRYV_API, scopeStreamId: SCOPE })).to.throw(/capabilityUrl/);
      expect(() => cmc.requestAcceptUrl({ authUrl: BASE, pryvApi: PRYV_API, capabilityUrl: CAP_URL })).to.throw(/scopeStreamId/);
      expect(() => cmc.requestAcceptUrl({ authUrl: BASE, capabilityUrl: CAP_URL, scopeStreamId: SCOPE })).to.throw(/pryvApi/);
    });

    it('[CMCAH5] requestAccept resolves with the postMessage payload', async function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      const stub = stubPopupWindow();
      const prevWindow = global.window;
      global.window = stub.win;
      try {
        const p = cmc.requestAccept({
          authUrl: BASE,
          pryvApi: PRYV_API,
          capabilityUrl: CAP_URL,
          scopeStreamId: SCOPE,
          timeoutMs: 1000
        });
        // Simulate the page posting the result.
        setTimeout(function () {
          stub.post({ source: stub.popup, data: { type: 'cmc-accept-result', ok: true, dataGrantApiEndpoint: 'https://t@x/', acceptEventId: 'ev-1' } });
        }, 5);
        const result = await p;
        expect(result.ok).to.equal(true);
        // an endpoint posted by the page is not part of the result contract
        expect(result).to.not.have.property('dataGrantApiEndpoint');
        expect(result.acceptEventId).to.equal('ev-1');
      } finally {
        global.window = prevWindow;
      }
    });

    it('[CMCAH6] requestAccept rejects with CmcError on popup-closed', async function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      const fakePopup = { closed: false, close: function () { this.closed = true; } };
      const fakeWindow = {
        open: function () { return fakePopup; },
        addEventListener: function () {},
        removeEventListener: function () {},
        location: { assign: function () {} }
      };
      const prevWindow = global.window;
      global.window = fakeWindow;
      try {
        const p = cmc.requestAccept({
          authUrl: BASE,
          pryvApi: PRYV_API,
          capabilityUrl: CAP_URL,
          scopeStreamId: SCOPE,
          timeoutMs: 2000
        });
        setTimeout(function () { fakePopup.closed = true; }, 50);
        let caught;
        try { await p; } catch (e) { caught = e; }
        expect(caught).to.be.an('error');
        expect(caught.id).to.equal('cmc-accept-popup-closed');
      } finally {
        global.window = prevWindow;
      }
    });

    it('[CMCAH7] requestAccept rejects with cmc-accept-popup-blocked when window.open returns null', async function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      const fakeWindow = {
        open: function () { return null; },
        addEventListener: function () {},
        removeEventListener: function () {},
        location: { assign: function () {} }
      };
      const prevWindow = global.window;
      global.window = fakeWindow;
      try {
        let caught;
        try {
          await cmc.requestAccept({
            authUrl: BASE,
            pryvApi: PRYV_API,
            capabilityUrl: CAP_URL,
            scopeStreamId: SCOPE
          });
        } catch (e) { caught = e; }
        expect(caught).to.be.an('error');
        expect(caught.id).to.equal('cmc-accept-popup-blocked');
      } finally {
        global.window = prevWindow;
      }
    });

    it('[CMCAH8] requestAccept in redirect mode calls window.location.assign and resolves immediately', async function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      const assigned = [];
      const fakeWindow = {
        open: function () { return { closed: false, close: function () {} }; },
        addEventListener: function () {},
        removeEventListener: function () {},
        location: { assign: function (url) { assigned.push(url); } }
      };
      const prevWindow = global.window;
      global.window = fakeWindow;
      try {
        const result = await cmc.requestAccept({
          authUrl: BASE,
          pryvApi: PRYV_API,
          capabilityUrl: CAP_URL,
          scopeStreamId: SCOPE,
          returnUrl: 'https://app.example.com/callback'
        });
        expect(assigned).to.have.length(1);
        expect(assigned[0]).to.include('mode=redirect');
        expect(assigned[0]).to.include('returnUrl=' + encodeURIComponent('https://app.example.com/callback'));
        expect(result.ok).to.equal(true);
        expect(result.redirected).to.equal(true);
      } finally {
        global.window = prevWindow;
      }
    });
  });

  describe('[CMCSUH] scope-update hand-off helpers (requestScopeUpdateUrl + requestScopeUpdate)', function () {
    const BASE = 'https://access.pryv.me/access/v3/cmc-scope-update';
    const PRYV_API = 'https://reg.pryv.me/';
    const SCOPE_REQ = 'evt-scope-req-abc123';

    it('[CMCSUH1] requestScopeUpdateUrl builds popup-mode URL', function () {
      const url = cmc.requestScopeUpdateUrl({
        authUrl: BASE,
        pryvApi: PRYV_API,
        scopeRequestEventId: SCOPE_REQ,
        scopeStreamId: ':_cmc:apps:my-app:collectors:bob--pryv-me',
      });
      const u = new URL(url);
      expect(u.searchParams.get('scopeRequestEventId')).to.equal(SCOPE_REQ);
      expect(u.searchParams.get('scopeStreamId')).to.equal(':_cmc:apps:my-app:collectors:bob--pryv-me');
      expect(u.searchParams.get('pryvApi')).to.equal(PRYV_API);
      expect(u.searchParams.get('mode')).to.equal('popup');
      expect(u.searchParams.get('returnUrl')).to.equal(null);
    });

    it('[CMCSUH2] requestScopeUpdateUrl switches to redirect when returnUrl is given', function () {
      const url = cmc.requestScopeUpdateUrl({
        authUrl: BASE,
        pryvApi: PRYV_API,
        scopeRequestEventId: SCOPE_REQ,
        returnUrl: 'https://app.example.com/done',
      });
      const u = new URL(url);
      expect(u.searchParams.get('mode')).to.equal('redirect');
      expect(u.searchParams.get('returnUrl')).to.equal('https://app.example.com/done');
    });

    it('[CMCSUH3] requestScopeUpdateUrl throws when required options are missing', function () {
      expect(() => cmc.requestScopeUpdateUrl({ pryvApi: PRYV_API, scopeRequestEventId: SCOPE_REQ })).to.throw(/authUrl/);
      expect(() => cmc.requestScopeUpdateUrl({ authUrl: BASE, pryvApi: PRYV_API })).to.throw(/scopeRequestEventId/);
      expect(() => cmc.requestScopeUpdateUrl({ authUrl: BASE, scopeRequestEventId: SCOPE_REQ })).to.throw(/pryvApi/);
    });

    it('[CMCSUH4] requestScopeUpdate resolves with the postMessage payload', async function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      const stub = stubPopupWindow();
      const prevWindow = global.window;
      global.window = stub.win;
      try {
        const p = cmc.requestScopeUpdate({
          authUrl: BASE,
          pryvApi: PRYV_API,
          scopeRequestEventId: SCOPE_REQ,
          timeoutMs: 1000,
        });
        setTimeout(function () {
          stub.post({ source: stub.popup, data: { type: 'cmc-scope-update-result', ok: true, updateEventId: 'su-ev-1', action: 'accept', peerNotified: false } });
        }, 5);
        const result = await p;
        expect(result.ok).to.equal(true);
        expect(result.updateEventId).to.equal('su-ev-1');
        expect(result.action).to.equal('accept');
        expect(result.peerNotified).to.equal(false);
      } finally {
        global.window = prevWindow;
      }
    });

    it('[CMCSUH5] requestScopeUpdate rejects on popup-blocked', async function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      const fakeWindow = {
        open: function () { return null; },
        addEventListener: function () {},
        removeEventListener: function () {},
        location: { assign: function () {} },
      };
      const prevWindow = global.window;
      global.window = fakeWindow;
      try {
        let caught;
        try {
          await cmc.requestScopeUpdate({
            authUrl: BASE,
            pryvApi: PRYV_API,
            scopeRequestEventId: SCOPE_REQ,
          });
        } catch (e) { caught = e; }
        expect(caught).to.be.an('error');
        expect(caught.id).to.equal('cmc-scope-update-popup-blocked');
      } finally {
        global.window = prevWindow;
      }
    });

    it('[CMCSUH6] requestScopeUpdate redirect mode calls location.assign', async function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      const assigned = [];
      const fakeWindow = {
        open: function () { return { closed: false, close: function () {} }; },
        addEventListener: function () {},
        removeEventListener: function () {},
        location: { assign: function (url) { assigned.push(url); } },
      };
      const prevWindow = global.window;
      global.window = fakeWindow;
      try {
        const result = await cmc.requestScopeUpdate({
          authUrl: BASE,
          pryvApi: PRYV_API,
          scopeRequestEventId: SCOPE_REQ,
          returnUrl: 'https://app.example.com/done',
        });
        expect(assigned).to.have.length(1);
        expect(assigned[0]).to.include('mode=redirect');
        expect(result.ok).to.equal(true);
        expect(result.redirected).to.equal(true);
      } finally {
        global.window = prevWindow;
      }
    });
  });

  /**
   * Minimal browser stub for the popup hand-off helpers: `open` returns
   * `popup`; `post(ev)` delivers a message event to every listener.
   */
  function stubPopupWindow () {
    const listeners = [];
    const popup = { closed: false, close: function () { this.closed = true; } };
    const win = {
      open: function () { return popup; },
      addEventListener: function (type, handler) { if (type === 'message') listeners.push(handler); },
      removeEventListener: function (type, handler) {
        if (type !== 'message') return;
        const i = listeners.indexOf(handler);
        if (i >= 0) listeners.splice(i, 1);
      },
      location: { assign: function () { throw new Error('redirect path not expected in this test'); } }
    };
    function post (ev) { for (const h of listeners.slice()) h(ev); }
    return { win, popup, post, listeners };
  }

  /** Resolves to 'pending' if `p` has not settled within `ms`. */
  function stateAfter (p, ms) {
    return Promise.race([
      p.then(function () { return 'resolved'; }, function () { return 'rejected'; }),
      new Promise(function (resolve) { setTimeout(function () { resolve('pending'); }, ms); })
    ]);
  }

  describe('[CMS] popup hand-off only trusts messages from the popup it opened', function () {
    const BASE = 'https://example.com/cmc-accept';
    const PRYV_API = 'https://reg.pryv.me/';
    const CAP_URL = 'https://cap-token@host.example/';
    const SCOPE = ':_cmc:apps:test';
    let prevWindow;
    beforeEach(function () {
      // stubs `window`, which a real browser does not let a test replace
      if (typeof document !== 'undefined') return this.skip();
      prevWindow = global.window;
    });
    afterEach(function () {
      if (typeof document !== 'undefined') return;
      global.window = prevWindow;
    });

    it('[CMS1] requestAccept ignores a forged result from another window, then resolves with the popup result', async function () {
      const stub = stubPopupWindow();
      global.window = stub.win;
      const p = cmc.requestAccept({ authUrl: BASE, pryvApi: PRYV_API, capabilityUrl: CAP_URL, scopeStreamId: SCOPE, timeoutMs: 2000 });
      const otherWindow = { closed: false };
      stub.post({ source: otherWindow, origin: 'https://example.com', data: { type: 'cmc-accept-result', ok: true, dataGrantApiEndpoint: 'https://evil@attacker.example/', acceptEventId: 'forged' } });
      stub.post({ data: { type: 'cmc-accept-result', ok: true, dataGrantApiEndpoint: 'https://evil@attacker.example/', acceptEventId: 'no-source' } });
      stub.post({ source: otherWindow, data: { type: 'cmc-accept-result', ok: false, reason: 'forged-failure' } });
      expect(await stateAfter(p, 30)).to.equal('pending');
      expect(stub.listeners.length).to.equal(1);
      stub.post({ source: stub.popup, origin: 'https://example.com', data: { type: 'cmc-accept-result', ok: true, acceptEventId: 'ev-1' } });
      const result = await p;
      expect(result.acceptEventId).to.equal('ev-1');
      expect(stub.listeners.length).to.equal(0);
    });

    it('[CMS2] requestAccept with expectedOrigin also ignores a popup message from another origin', async function () {
      const stub = stubPopupWindow();
      global.window = stub.win;
      const p = cmc.requestAccept({ authUrl: BASE, pryvApi: PRYV_API, capabilityUrl: CAP_URL, scopeStreamId: SCOPE, timeoutMs: 2000, expectedOrigin: 'https://account.example.com' });
      stub.post({ source: stub.popup, origin: 'https://other.example.com', data: { type: 'cmc-accept-result', ok: true, dataGrantApiEndpoint: 'https://evil@attacker.example/', acceptEventId: 'forged' } });
      expect(await stateAfter(p, 30)).to.equal('pending');
      stub.post({ source: stub.popup, origin: 'https://account.example.com', data: { type: 'cmc-accept-result', ok: true, acceptEventId: 'ev-2' } });
      const result = await p;
      expect(result.acceptEventId).to.equal('ev-2');
    });

    it('[CMS3] requestScopeUpdate ignores a forged result from another window, then resolves with the popup result', async function () {
      const stub = stubPopupWindow();
      global.window = stub.win;
      const p = cmc.requestScopeUpdate({ authUrl: 'https://example.com/cmc-scope-update', pryvApi: PRYV_API, scopeRequestEventId: 'sr-1', timeoutMs: 2000 });
      const otherWindow = { closed: false };
      stub.post({ source: otherWindow, data: { type: 'cmc-scope-update-result', ok: true, updateEventId: 'forged', action: 'accept' } });
      stub.post({ data: { type: 'cmc-scope-update-result', ok: false, reason: 'forged-failure' } });
      expect(await stateAfter(p, 30)).to.equal('pending');
      stub.post({ source: stub.popup, data: { type: 'cmc-scope-update-result', ok: true, updateEventId: 'su-ev-2', action: 'refuse' } });
      const result = await p;
      expect(result.updateEventId).to.equal('su-ev-2');
      expect(result.action).to.equal('refuse');
    });

    it('[CMS4] requestScopeUpdate with expectedOrigin also ignores a popup message from another origin', async function () {
      const stub = stubPopupWindow();
      global.window = stub.win;
      const p = cmc.requestScopeUpdate({ authUrl: 'https://example.com/cmc-scope-update', pryvApi: PRYV_API, scopeRequestEventId: 'sr-1', timeoutMs: 2000, expectedOrigin: 'https://account.example.com' });
      stub.post({ source: stub.popup, origin: 'https://other.example.com', data: { type: 'cmc-scope-update-result', ok: true, updateEventId: 'forged', action: 'accept' } });
      expect(await stateAfter(p, 30)).to.equal('pending');
      stub.post({ source: stub.popup, origin: 'https://account.example.com', data: { type: 'cmc-scope-update-result', ok: true, updateEventId: 'su-ev-3', action: 'accept' } });
      const result = await p;
      expect(result.updateEventId).to.equal('su-ev-3');
    });

    it('[CMS5] expectedOrigin is reduced to its origin: trailing slash, case and default port still match', async function () {
      const variants = ['https://account.example.com/', 'HTTPS://Account.Example.com', 'https://account.example.com:443/some/path'];
      for (const expectedOrigin of variants) {
        const stub = stubPopupWindow();
        global.window = stub.win;
        const p = cmc.requestAccept({ authUrl: BASE, pryvApi: PRYV_API, capabilityUrl: CAP_URL, scopeStreamId: SCOPE, timeoutMs: 2000, expectedOrigin });
        stub.post({ source: stub.popup, origin: 'https://account.example.com', data: { type: 'cmc-accept-result', ok: true, acceptEventId: 'ev-5' } });
        expect(await stateAfter(p, 30), expectedOrigin).to.equal('resolved');
        expect((await p).acceptEventId).to.equal('ev-5');
      }
      const stub = stubPopupWindow();
      global.window = stub.win;
      const p = cmc.requestScopeUpdate({ authUrl: 'https://example.com/cmc-scope-update', pryvApi: PRYV_API, scopeRequestEventId: 'sr-1', timeoutMs: 2000, expectedOrigin: 'HTTPS://Account.Example.com:443/' });
      stub.post({ source: stub.popup, origin: 'https://account.example.com', data: { type: 'cmc-scope-update-result', ok: true, updateEventId: 'su-ev-5', action: 'accept' } });
      expect(await stateAfter(p, 30)).to.equal('resolved');
    });

    it('[CMS6] an unparsable expectedOrigin rejects immediately without opening the popup', async function () {
      for (const call of [
        function (o) { return cmc.requestAccept(Object.assign({ authUrl: BASE, pryvApi: PRYV_API, capabilityUrl: CAP_URL, scopeStreamId: SCOPE, timeoutMs: 2000 }, o)); },
        function (o) { return cmc.requestScopeUpdate(Object.assign({ authUrl: 'https://example.com/cmc-scope-update', pryvApi: PRYV_API, scopeRequestEventId: 'sr-1', timeoutMs: 2000 }, o)); }
      ]) {
        for (const expectedOrigin of ['account.example.com', 'not a url', 42]) {
          const stub = stubPopupWindow();
          let opened = false;
          stub.win.open = function () { opened = true; return stub.popup; };
          global.window = stub.win;
          let caught;
          try { await call({ expectedOrigin }); } catch (e) { caught = e; }
          expect(caught, String(expectedOrigin)).to.be.an('error');
          expect(caught.id).to.equal('cmc-invalid-expected-origin');
          expect(opened).to.equal(false);
          expect(stub.listeners.length).to.equal(0);
        }
      }
    });
  });

  describe('[CMCL1OH] J8 acceptInvite resolves dataGrantAccessId on waitForCompletion', function () {
    it('[CMCL1OH1] returns dataGrantAccessId from the post-completion getOne', async function () {
      // Two-phase: events.create returns status pending; pollTriggerCompletion
      // calls events.getOne and reads the final dataGrantAccessId.
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'accept-1', streamIds: params.streamIds, content: { status: 'pending' } } };
          },
          'events.getOne': function () {
            return {
              event: {
                id: 'accept-1',
                content: { status: 'completed', dataGrantAccessId: 'dg-xyz' }
              }
            };
          }
        }
      });
      const r = await cmc.acceptInvite(conn, 'https://t@x/', {
        scopeStreamId: ':_cmc:apps:test',
        completionPollIntervalMs: 5,
        completionTimeoutMs: 1000,
        pryv: offlinePryvOfferReadFails()
      });
      expect(r.acceptEventId).to.equal('accept-1');
      expect(r.dataGrantAccessId).to.equal('dg-xyz');
    });
  });

  describe('[CMCXR] revocation arrivals', function () {
    // The arrival names the withdrawing side's own access id, which matches
    // nothing here. These helpers key on what this account actually holds.
    const REQUESTER_ARRIVAL = {
      id: 'evt-rev-1',
      type: 'consent/revoke-cmc',
      time: 1789000000,
      content: {
        from: { username: 'bob', host: 'pryv.me' },
        reason: { en: 'no longer needed' },
        accessId: 'their-side-id',
        backChannelAccessId: 'bc-local',
        inviteEventId: 'invite-1',
        scopeStreamId: ':_cmc:apps:my-app:study-a',
        revokedAccessIds: ['bc-local'],
        status: 'delivered'
      }
    };
    const ACCEPTER_ARRIVAL = {
      id: 'evt-rev-2',
      type: 'consent/revoke-cmc',
      content: {
        from: { username: 'alice', host: 'pryv.me' },
        accessId: 'their-side-id',
        dataGrantAccessId: 'dg-local',
        offerEventId: 'offer-1',
        acceptEventId: 'accept-1',
        scopeStreamId: ':_cmc:apps:my-app:study-a',
        revokedAccessIds: ['dg-local']
      }
    };
    // What an older server sends: no receiver-side enrichment at all.
    const LEGACY_ARRIVAL = {
      id: 'evt-rev-3',
      type: 'consent/revoke-cmc',
      content: { from: { username: 'bob', host: 'pryv.me' }, accessId: 'their-side-id', appCode: 'my-app' }
    };

    it('[CMCXRA] maps a requester-side arrival to local handles', function () {
      const r = cmc.revocationFromEvent(REQUESTER_ARRIVAL);
      expect(r.side).to.equal('requester');
      expect(r.localAccessId).to.equal('bc-local');
      expect(r.inviteEventId).to.equal('invite-1');
      expect(r.scopeStreamId).to.equal(':_cmc:apps:my-app:study-a');
      expect(r.revokedAccessIds).to.eql(['bc-local']);
      // The sender's id is surfaced, but never as something to look up here.
      expect(r.peerAccessId).to.equal('their-side-id');
      expect(r.eventId).to.equal('evt-rev-1');
      expect(r.time).to.equal(1789000000);
    });

    it('[CMCXRB] maps an accepter-side arrival to its own grant + trigger ids', function () {
      const r = cmc.revocationFromEvent(ACCEPTER_ARRIVAL);
      expect(r.side).to.equal('accepter');
      expect(r.localAccessId).to.equal('dg-local');
      expect(r.offerEventId).to.equal('offer-1');
      expect(r.acceptEventId).to.equal('accept-1');
      expect(r.inviteEventId).to.equal(null);
    });

    it('[CMCXRC] degrades on an arrival from a server without the enrichment', function () {
      const r = cmc.revocationFromEvent(LEGACY_ARRIVAL);
      expect(r.side).to.equal(null);
      expect(r.localAccessId).to.equal(null);
      expect(r.revokedAccessIds).to.eql([]);
      expect(r.scopeStreamId).to.equal(null);
      expect(r.peerAccessId).to.equal('their-side-id');
    });

    it('[CMCXRD] survives an empty or contentless event without throwing', function () {
      const r = cmc.revocationFromEvent({});
      expect(r.side).to.equal(null);
      expect(r.revokedAccessIds).to.eql([]);
      expect(cmc.revocationFromEvent(null).eventId).to.equal(null);
    });

    it('[CMCXRE] matches a relationship on any shared identifier', function () {
      const r = cmc.revocationFromEvent(REQUESTER_ARRIVAL);
      expect(cmc.revocationMatches(r, { accessId: 'bc-local' })).to.equal(true);
      expect(cmc.revocationMatches(r, { inviteEventId: 'invite-1' })).to.equal(true);
      expect(cmc.revocationMatches(r, { scopeStreamId: ':_cmc:apps:my-app:study-a' })).to.equal(true);
      // An access that was swept alongside the addressed one still matches.
      const swept = cmc.revocationFromEvent({
        content: { ...REQUESTER_ARRIVAL.content, revokedAccessIds: ['bc-local', 'bc-older'] }
      });
      expect(cmc.revocationMatches(swept, { accessId: 'bc-older' })).to.equal(true);
    });

    it('[CMCXRS] an accessId with a serial, as accesses.get lists an updated access, names the same access', function () {
      const r = cmc.revocationFromEvent(REQUESTER_ARRIVAL);
      expect(cmc.revocationMatches(r, { accessId: 'bc-local:3' })).to.equal(true);
      const swept = cmc.revocationFromEvent({ content: { ...REQUESTER_ARRIVAL.content, revokedAccessIds: ['bc-local', 'bc-older:1'] } });
      expect(cmc.revocationMatches(swept, { accessId: 'bc-older' })).to.equal(true);
      for (const accessId of ['bc-local-2', 'bc', 'bc-local2:3', 'other:3', '']) {
        expect(cmc.revocationMatches(r, { accessId }), accessId).to.equal(false);
      }
      // narrower than the scope both share: a disagreeing id is still no match
      expect(cmc.revocationMatches(r, { accessId: 'other:1', scopeStreamId: ':_cmc:apps:my-app:study-a' })).to.equal(false);
    });

    it('[CMCXRF] refuses a relationship with nothing in common', function () {
      // The case that matters: two relationships with one peer. A loose match
      // would have an app tear down the wrong one.
      const r = cmc.revocationFromEvent(REQUESTER_ARRIVAL);
      expect(cmc.revocationMatches(r, { scopeStreamId: ':_cmc:apps:my-app:study-b' })).to.equal(false);
      expect(cmc.revocationMatches(r, { accessId: 'some-other-access' })).to.equal(false);
      expect(cmc.revocationMatches(r, {})).to.equal(false);
      expect(cmc.revocationMatches(r, null)).to.equal(false);
      expect(cmc.revocationMatches(null, { accessId: 'bc-local' })).to.equal(false);
    });

    it('[CMCXRG] a legacy arrival still matches on the ids it does carry', function () {
      const r = cmc.revocationFromEvent({ content: { accessId: 'x', offerEventId: 'offer-9' } });
      expect(cmc.revocationMatches(r, { offerEventId: 'offer-9' })).to.equal(true);
      expect(cmc.revocationMatches(r, { scopeStreamId: ':_cmc:apps:a:b' })).to.equal(false);
    });

    it('[CMCXRH] one open link, several subjects: a revocation matches only its own', function () {
      // The case that makes a loose match dangerous. Every accepter of one
      // open (multi-use) invite gets a relationship carrying the SAME
      // inviteEventId and the SAME scopeStreamId, because those name the LINK,
      // not the subject. Falling through to them matched every other subject
      // of the same study, and a caller acting on that tore down the wrong
      // relationship.
      const SCOPE = ':_cmc:apps:study-app:study-a';
      const bobRevoked = cmc.revocationFromEvent({
        id: 'evt-rev-bob',
        content: {
          from: { username: 'bob', host: 'pryv.me' },
          accessId: 'bob-side-id',
          backChannelAccessId: 'bc-bob',
          inviteEventId: 'invite-1',
          scopeStreamId: SCOPE,
          revokedAccessIds: ['bc-bob']
        }
      });
      const aliceRelationship = {
        accessId: 'bc-alice',
        inviteEventId: 'invite-1',
        scopeStreamId: SCOPE,
        from: { username: 'alice', host: 'pryv.me' }
      };

      expect(cmc.revocationMatches(bobRevoked, aliceRelationship)).to.equal(false);
      // Same, with NO peer filter: the access id alone must settle it, or the
      // shared inviteEventId/scopeStreamId would rescue the match. This is the
      // assertion that fails if the tiers ever fall through again.
      expect(cmc.revocationMatches(bobRevoked, {
        accessId: 'bc-alice', inviteEventId: 'invite-1', scopeStreamId: SCOPE
      })).to.equal(false);
      // Even without the access id, the peer filter settles it.
      expect(cmc.revocationMatches(bobRevoked, {
        inviteEventId: 'invite-1', from: { username: 'alice', host: 'pryv.me' }
      })).to.equal(false);
      // Bob's own relationship still matches, by either route.
      expect(cmc.revocationMatches(bobRevoked, { accessId: 'bc-bob' })).to.equal(true);
      expect(cmc.revocationMatches(bobRevoked, {
        inviteEventId: 'invite-1', from: { username: 'bob', host: 'pryv.me' }
      })).to.equal(true);
    });

    it('[CMCXRI] a narrower identifier that disagrees is decisive', function () {
      // No fall-through: a matching scope must not rescue a mismatched access.
      const r = cmc.revocationFromEvent({
        content: {
          accessId: 'their-id',
          backChannelAccessId: 'bc-local',
          scopeStreamId: ':_cmc:apps:a:b',
          revokedAccessIds: ['bc-local']
        }
      });
      expect(cmc.revocationMatches(r, {
        accessId: 'bc-other', scopeStreamId: ':_cmc:apps:a:b'
      })).to.equal(false);
      expect(cmc.revocationMatches(r, {
        accessId: 'bc-local', scopeStreamId: ':_cmc:apps:zzz'
      })).to.equal(true);
      // An id the record cannot speak to is not decisive: it falls to the next
      // tier rather than answering false.
      const legacy = cmc.revocationFromEvent({ content: { accessId: 'their-id', offerEventId: 'offer-9' } });
      expect(cmc.revocationMatches(legacy, {
        accessId: 'whatever-we-hold', offerEventId: 'offer-9'
      })).to.equal(true);
    });

    it('[CMCXRJ] a record without revokedAccessIds does not throw', function () {
      // A hand-built record, or a raw event passed by mistake, must not take
      // down a Monitor callback.
      expect(cmc.revocationMatches({ localAccessId: 'a' }, { accessId: 'a' })).to.equal(true);
      expect(cmc.revocationMatches({ localAccessId: 'a' }, { accessId: 'b' })).to.equal(false);
      expect(cmc.revocationMatches({}, { accessId: 'a' })).to.equal(false);
    });

    it('[CMCXRK] a non-object from or reason is dropped, not passed through', function () {
      const r = cmc.revocationFromEvent({ content: { from: 'bob', reason: 'because' } });
      expect(r.from).to.equal(null);
      expect(r.reason).to.equal(null);
      // And the filter refuses rather than throwing on it.
      expect(cmc.revocationMatches(r, { from: { username: 'bob', host: 'pryv.me' } })).to.equal(false);
    });

    it('[CMCXRL] surfaces revokedAt when the sender stamped it, null otherwise', function () {
      const stamped = cmc.revocationFromEvent({
        content: { ...ACCEPTER_ARRIVAL.content, revokedAt: 1789000000.5 }
      });
      expect(stamped.revokedAt).to.equal(1789000000.5);
      expect(cmc.revocationFromEvent(ACCEPTER_ARRIVAL).revokedAt).to.equal(null);
      expect(cmc.revocationFromEvent(LEGACY_ARRIVAL).revokedAt).to.equal(null);
      expect(cmc.revocationFromEvent({ content: { revokedAt: 'yesterday' } }).revokedAt).to.equal(null);
      expect(cmc.revocationFromEvent({}).revokedAt).to.equal(null);
    });

    it('[CMCXRM] a superseded arrival is surfaced and matches no relationship', function () {
      // A late notice the receiving server dropped because the relationship was
      // re-established since. The server does not enrich such an arrival, but
      // the sender's own scope, offer and invite ids (an open link re-accepted
      // keeps the same invite and offer) match the live relationship through
      // those tiers, so without the guard an app acting on the match would drop
      // endpoints that still work.
      const superseded = cmc.revocationFromEvent({
        ...REQUESTER_ARRIVAL,
        content: { ...REQUESTER_ARRIVAL.content, revokedAccessIds: [], superseded: 'relationship-re-established' }
      });
      expect(superseded.superseded).to.equal('relationship-re-established');
      expect(cmc.revocationMatches(superseded, { accessId: 'bc-local' })).to.equal(false);
      expect(cmc.revocationMatches(superseded, { inviteEventId: 'invite-1' })).to.equal(false);
      expect(cmc.revocationMatches(superseded, { scopeStreamId: ':_cmc:apps:my-app:study-a' })).to.equal(false);
      // A raw event passed by mistake is ignored the same way.
      expect(cmc.revocationMatches({
        content: { superseded: 'relationship-re-established' }, localAccessId: 'bc-local'
      }, { accessId: 'bc-local' })).to.equal(false);
      // Absent, empty or non-string: not superseded, and the match is unchanged.
      expect(cmc.revocationFromEvent(REQUESTER_ARRIVAL).superseded).to.equal(null);
      expect(cmc.revocationFromEvent(LEGACY_ARRIVAL).superseded).to.equal(null);
      expect(cmc.revocationFromEvent({ content: { superseded: '' } }).superseded).to.equal(null);
      expect(cmc.revocationFromEvent({ content: { superseded: true } }).superseded).to.equal(null);
      expect(cmc.revocationMatches(cmc.revocationFromEvent(REQUESTER_ARRIVAL), { accessId: 'bc-local' })).to.equal(true);
    });
  });
});

// --- Group membership ---

/** A `pryv` module whose Connection reads one offer event (for readOffer). */
function fakePryvWithOffer (offerContent) {
  const stub = {
    apiOne: async function (method, _params, expectedKey) {
      if (method === 'events.get') return { events: [{ id: 'offer-m', content: offerContent }] }[expectedKey];
      throw new Error('unexpected method: ' + method);
    },
    service: { info: async () => { throw new Error('not stubbed'); } },
    accessInfo: async () => { throw new Error('not stubbed'); }
  };
  return {
    Connection: function () { return stub; },
    utils: { decomposeAPIEndpoint: () => ({ username: null, host: '' }) }
  };
}

/** What `pryv.Connection.apiOne` throws for an error answer (a PryvError). */
function apiError (id, dataId) {
  const err = new Error('Error for api method: "events.create" >> ' + id);
  err.name = 'PryvError';
  err.innerObject = { id, message: 'refused', data: dataId ? { id: dataId } : undefined };
  return err;
}

const GROUP = { username: 'practice', host: 'pryv.me' };
const PATIENT = { username: 'patient', host: 'other.example' };
const TEAM = ':_cmc:apps:practice:team-a';

describe('[CMCM] @pryv/cmc group membership', function () {
  describe('[CMCMC] constants and error ids', function () {
    it('[CMCMC1] exposes the two membership event types', function () {
      expect(cmc.ET_MEMBER_ACCESS).to.equal('consent/member-access-cmc');
      expect(cmc.ET_MEMBER_REVOKE).to.equal('consent/member-revoke-cmc');
    });

    it('[CMCMC2] mirrors every membership id of the server catalogue', function () {
      const atWrite = {
        MEMBER_ACCESS_NOT_MEMBER: 'cmc-member-access-not-member',
        MEMBER_ACCESS_RELATIONSHIP_NOT_FOUND: 'cmc-member-access-relationship-not-found',
        MEMBER_ACCESS_SCOPE_OUTSIDE_MEMBERSHIP: 'cmc-member-access-scope-outside-membership',
        MEMBER_ACCESS_PERMISSIONS_NOT_SUBSET: 'cmc-member-access-permissions-not-subset',
        MEMBER_ACCESS_EXPIRY_OUT_OF_RANGE: 'cmc-member-access-expiry-out-of-range',
        MEMBER_ACCESS_RATE_LIMITED: 'cmc-member-access-rate-limited',
        MEMBER_ACCESS_IN_FLIGHT: 'cmc-member-access-in-flight',
        MEMBERSHIP_PERMISSIONS_INVALID: 'cmc-membership-permissions-invalid',
        MEMBER_STAMP_INVALID: 'cmc-member-stamp-invalid'
      };
      const onTrigger = {
        MEMBER_ACCESS_GRANT_NOT_DELEGABLE: 'cmc-member-access-grant-not-delegable',
        MEMBER_ACCESS_PEER_REJECTED: 'cmc-member-access-peer-rejected',
        MEMBER_ACCESS_PEER_UNREACHABLE: 'cmc-member-access-peer-unreachable',
        MEMBER_ACCESS_MEMBERSHIP_GONE: 'cmc-member-access-membership-gone',
        MEMBER_ACCESS_NOT_RETRYABLE: 'cmc-member-access-not-retryable',
        MEMBER_REVOKE_RESIDUAL: 'cmc-member-revoke-residual',
        MEMBER_CHANNEL_NOT_SUPPORTED: 'cmc-member-channel-not-supported'
      };
      for (const [k, v] of Object.entries(Object.assign({}, atWrite, onTrigger))) {
        expect(cmc.errorIds[k], k).to.equal(v);
      }
      // client-side only
      expect(cmc.errorIds.MEMBER_ACCESS_UNSUPPORTED).to.equal('cmc-member-access-unsupported');
      expect(cmc.errorIds.MEMBER_ACCESS_TOKEN_MISSING).to.equal('cmc-member-access-token-missing');
      expect(cmc.errorIds.MEMBERSHIP_OFFER_EXPECTED).to.equal('cmc-membership-offer-expected');
    });

    it('[CMCMC3] mirrors the offer-stream and invalidate-link scope ids of the server catalogue', function () {
      expect(cmc.errorIds.OFFER_STREAM_NOT_OFFERABLE).to.equal('cmc-offer-stream-not-offerable');
      expect(cmc.errorIds.INVALIDATE_LINK_SCOPE_MISMATCH).to.equal('cmc-invalidate-link-scope-mismatch');
      // distinct from the lexicon check
      expect(cmc.errorIds.OFFER_INVALID_PERMISSIONS).to.equal('cmc-offer-invalid-permissions');
      // the server never shipped this id: not mirrored
      expect(cmc.errorIds).to.not.have.property('OFFER_PERMISSIONS_INVALID');
      expect(Object.values(cmc.errorIds)).to.not.include('cmc-offer-permissions-invalid');
    });

    it('[CMCMC4] mirrors the accept-retry refusal ids of the server catalogue', function () {
      expect(cmc.errorIds.ACCEPT_WITHDRAWN).to.equal('cmc-accept-withdrawn');
      expect(cmc.errorIds.INCOMING_ACCEPT_SUPERSEDED).to.equal('cmc-incoming-accept-superseded');
    });

    it('[CMCMC5] exposes the relationship record type and the member chat rate-limit id', function () {
      expect(cmc.ET_RELATIONSHIP).to.equal('consent/relationship-cmc');
      expect(cmc.errorIds.MEMBER_CHAT_RATE_LIMITED).to.equal('cmc-member-chat-rate-limited');
    });
  });

  describe('[CMCMO] offers: createInvite, readOffer, acceptInvite', function () {
    function createStub () {
      return makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'inv-1', streamIds: params.streamIds, content: Object.assign({}, params.content, { capabilityUrl: 'https://cap@g.pryv.me/' }) } };
          }
        }
      });
    }

    it('[CMCMO1] createInvite passes allowUserChoice through to request.allowUserChoice', async function () {
      const conn = createStub();
      await cmc.createInvite(conn, {
        appCode: 'practice', scopeStreamId: TEAM, displayName: 'Practice', requestedPermissions: [], allowUserChoice: true
      });
      expect(conn.calls[0].params.content.request.allowUserChoice).to.equal(true);
      const conn2 = createStub();
      await cmc.createInvite(conn2, { appCode: 'practice', scopeStreamId: TEAM, displayName: 'Practice', requestedPermissions: [] });
      expect(conn2.calls[0].params.content.request).to.not.have.property('allowUserChoice');
    });

    it('[RVEK] createInvite writes requireVerifiedEmail only when given', async function () {
      for (const requireVerifiedEmail of [true, false]) {
        const conn = createStub();
        await cmc.createInvite(conn, {
          appCode: 'practice',
          scopeStreamId: TEAM,
          displayName: 'Practice',
          requestedPermissions: [{ streamId: ':system:email', level: 'read' }],
          requireVerifiedEmail
        });
        expect(conn.calls[0].params.content.request.requireVerifiedEmail).to.equal(requireVerifiedEmail);
      }
      const conn2 = createStub();
      await cmc.createInvite(conn2, { appCode: 'practice', scopeStreamId: TEAM, displayName: 'Practice', requestedPermissions: [] });
      expect(conn2.calls[0].params.content.request).to.not.have.property('requireVerifiedEmail');
    });

    it('[RVEL] readOffer reports requireVerifiedEmail (false when absent)', async function () {
      const plain = await cmc.readOffer('https://c@x/', { pryv: fakePryvWithOffer({ request: { permissions: [] } }) });
      expect(plain.requireVerifiedEmail).to.equal(false);
      const requiring = await cmc.readOffer('https://c@x/', {
        pryv: fakePryvWithOffer({ request: { permissions: [{ streamId: ':system:email', level: 'read' }], requireVerifiedEmail: true } })
      });
      expect(requiring.requireVerifiedEmail).to.equal(true);
    });

    it('[RVEM] errorIds names the refusal of an unproved address', function () {
      expect(cmc.errorIds.VERIFIED_EMAIL_REQUIRED).to.equal('cmc-verified-email-required');
    });

    it('[CMCMO2] readOffer reports accessType, membership and allowUserChoice', async function () {
      const plain = await cmc.readOffer('https://c@x/', { pryv: fakePryvWithOffer({ request: { permissions: [] } }) });
      expect(plain.accessType).to.equal('shared');
      expect(plain.membership).to.equal(false);
      expect(plain.allowUserChoice).to.equal(false);
      const delegable = await cmc.readOffer('https://c@x/', {
        pryv: fakePryvWithOffer({ request: { permissions: [], accessType: 'app', allowUserChoice: true } })
      });
      expect(delegable.accessType).to.equal('app');
      expect(delegable.allowUserChoice).to.equal(true);
      // A membership offer always allows a subset, whatever it says.
      const membership = await cmc.readOffer('https://c@x/', {
        pryv: fakePryvWithOffer({ request: { permissions: [], membership: true, allowUserChoice: false } })
      });
      expect(membership.membership).to.equal(true);
      expect(membership.allowUserChoice).to.equal(true);
      expect(membership.accessType).to.equal('shared');
    });

    it('[CMCMO3] acceptInvite sends grantedPermissions when given', async function () {
      const conn = makeStubConnection({
        handlers: { 'events.create': function () { return { event: { id: 'acc-1', content: { status: 'pending' } } }; } }
      });
      await cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:a',
        grantedPermissions: [{ streamId: 'diary', level: 'read' }],
        waitForCompletion: false,
        pryv: fakePryvWithOffer({ request: { permissions: [] } })
      });
      expect(conn.calls[0].params.content.grantedPermissions).to.deep.equal([{ streamId: 'diary', level: 'read' }]);
    });
  });

  describe('[CMCMR] requestMembership / waitForMembership', function () {
    it('[CMCMR1] writes a single-use membership offer asking contribute on the team streams', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'mreq-1', streamIds: params.streamIds, content: Object.assign({}, params.content, { capabilityUrl: 'https://cap@member.pryv.me/', capabilityExpiresAt: 1800000000 }) } };
          }
        }
      });
      const res = await cmc.requestMembership(conn, {
        group: GROUP,
        scopeStreamIds: [TEAM, ':_cmc:apps:practice:team-b'],
        appCode: 'practice',
        displayName: 'Dr. Who'
      });
      const call = conn.calls[0];
      expect(call.method).to.equal('events.create');
      expect(call.params.type).to.equal('consent/request-cmc');
      expect(call.params.streamIds).to.deep.equal([':_cmc:apps:practice']);
      expect(call.params.content.capabilityRequested).to.equal(true);
      expect(call.params.content).to.not.have.property('capability');
      expect(call.params.content.request.membership).to.equal(true);
      expect(call.params.content.request.allowUserChoice).to.equal(true);
      expect(call.params.content.request).to.not.have.property('accessType');
      // A membership has no chat; alerts to the member stay.
      expect(call.params.content.request.features).to.deep.equal({ chat: false, systemMessaging: true });
      expect(call.params.content.request.permissions).to.deep.equal([
        { streamId: TEAM, level: 'contribute' },
        { streamId: ':_cmc:apps:practice:team-b', level: 'contribute' }
      ]);
      expect(res).to.deep.equal({
        inviteEventId: 'mreq-1',
        capabilityUrl: 'https://cap@member.pryv.me/',
        mode: 'single-use',
        expiresAt: 1800000000,
        group: GROUP
      });
    });

    it('[CMCMR6] caller features are merged over the membership default', async function () {
      const conn = makeStubConnection({
        handlers: { 'events.create': function (params) { return { event: { id: 'mreq-2', content: params.content } }; } }
      });
      await cmc.requestMembership(conn, {
        group: GROUP, scopeStreamIds: [TEAM], appCode: 'practice', displayName: 'X', features: { systemMessaging: false }
      });
      expect(conn.calls[0].params.content.request.features).to.deep.equal({ chat: false, systemMessaging: false });
    });

    it('[CMCMR2] refuses anything but team streams before writing', async function () {
      const conn = makeStubConnection({ handlers: {} });
      for (const bad of [[], [':_cmc:inbox'], ['diary'], [TEAM + ':chats:bob--pryv-me'], [':_cmc:apps:practice:collectors']]) {
        let err;
        try {
          await cmc.requestMembership(conn, { group: GROUP, scopeStreamIds: bad, appCode: 'practice', displayName: 'X' });
        } catch (e) { err = e; }
        expect(err, JSON.stringify(bad)).to.be.instanceOf(cmc.CmcError);
        expect(err.id).to.equal('cmc-membership-permissions-invalid');
      }
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCMR3] requires the group identity, appCode and displayName', async function () {
      const conn = makeStubConnection({ handlers: {} });
      const base = { group: GROUP, scopeStreamIds: [TEAM], appCode: 'practice', displayName: 'X' };
      for (const params of [
        Object.assign({}, base, { group: { username: 'practice' } }),
        Object.assign({}, base, { appCode: '' }),
        Object.assign({}, base, { displayName: undefined })
      ]) {
        let err;
        try { await cmc.requestMembership(conn, params); } catch (e) { err = e; }
        expect(err).to.be.instanceOf(Error);
      }
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCMR4] waitForMembership only takes the expected group\'s acceptance', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [
                { id: 'other', content: { from: { username: 'colleague', host: 'pryv.me' }, requesterAppCode: 'practice', grantedAccess: { apiEndpoint: 'https://x@colleague.pryv.me/' } } },
                { id: 'group', content: { from: GROUP, requesterAppCode: 'practice', grantedAccess: { apiEndpoint: 'https://m@practice.pryv.me/' }, features: { chat: true } } }
              ]
            };
          }
        }
      });
      const r = await cmc.waitForMembership(conn, { group: GROUP, appCode: 'practice', timeoutMs: 500, intervalMs: 10 });
      expect(r).to.deep.equal({
        acceptInboxEventId: 'group',
        membershipApiEndpoint: 'https://m@practice.pryv.me/',
        group: GROUP,
        features: { chat: true }
      });
      expect(conn.calls[0].params.streams).to.deep.equal([':_cmc:inbox']);
    });

    it('[CMCMR7] waitForMembership requires the membership marker when the arrival carries one', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.get': function () {
            return {
              events: [
                // newest first: an ordinary relationship with the same group
                { id: 'ordinary', content: { from: GROUP, requesterAppCode: 'practice', membership: false, grantedAccess: { apiEndpoint: 'https://o@practice.pryv.me/' } } },
                { id: 'member', content: { from: GROUP, requesterAppCode: 'practice', membership: true, grantedAccess: { apiEndpoint: 'https://m@practice.pryv.me/' } } }
              ]
            };
          }
        }
      });
      const r = await cmc.waitForMembership(conn, { group: GROUP, appCode: 'practice', timeoutMs: 500, intervalMs: 10 });
      expect(r.acceptInboxEventId).to.equal('member');
      expect(r.membershipApiEndpoint).to.equal('https://m@practice.pryv.me/');
    });

    it('[CMCMR5] waitForMembership requires the group identity', async function () {
      let err;
      try { await cmc.waitForMembership(makeStubConnection({ handlers: {} }), { appCode: 'practice' }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(Error);
    });
  });

  describe('[CMCMA] requestMemberAccess', function () {
    const MEMBER_ACCESS = {
      apiEndpoint: 'https://child@patient.other.example/',
      accessId: 'child-1',
      name: 'cmc-member--who--0123456789ab',
      expires: 1800086400,
      attribution: 'stamped'
    };

    it('[CMCMA1] writes the trigger and returns the access from the synchronous response', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return {
              event: { id: 'mint-1', streamIds: params.streamIds, content: Object.assign({}, params.content, { status: 'completed' }) },
              memberAccess: MEMBER_ACCESS
            };
          }
        }
      });
      const r = await cmc.requestMemberAccess(conn, {
        counterparty: PATIENT,
        scopeStreamId: TEAM + ':patient-1',
        permissions: [{ streamId: 'diary', level: 'read' }],
        expireAfter: 3600
      });
      const call = conn.calls[0];
      expect(call.params.type).to.equal('consent/member-access-cmc');
      expect(call.params.streamIds).to.deep.equal([TEAM + ':patient-1']);
      expect(call.params.content).to.deep.equal({
        counterparty: PATIENT,
        scopeStreamId: TEAM + ':patient-1',
        permissions: [{ streamId: 'diary', level: 'read' }],
        expireAfter: 3600
      });
      // The whole result is read: memberAccess sits beside event.
      expect(call.expectedKey).to.equal(undefined);
      expect(r).to.deep.equal(Object.assign({ triggerEventId: 'mint-1' }, MEMBER_ACCESS));
    });

    it('[CMCMA2] writes on streamId and sends only the fields given', async function () {
      const conn = makeStubConnection({
        handlers: { 'events.create': function () { return { event: { id: 'mint-2', content: { status: 'completed' } }, memberAccess: MEMBER_ACCESS }; } }
      });
      await cmc.requestMemberAccess(conn, { counterparty: PATIENT, streamId: TEAM });
      expect(conn.calls[0].params.streamIds).to.deep.equal([TEAM]);
      expect(conn.calls[0].params.content).to.deep.equal({ counterparty: PATIENT });
    });

    it('[CMCMA3] a refusal at write throws CmcError with the server id', async function () {
      const conn = makeStubConnection({
        handlers: { 'events.create': function () { return { error: apiError('invalid-operation', 'cmc-member-access-in-flight') }; } }
      });
      let err;
      try { await cmc.requestMemberAccess(conn, { counterparty: PATIENT, streamId: TEAM }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-member-access-in-flight');
      expect(err.cause.innerObject.data.id).to.equal('cmc-member-access-in-flight');
      expect(cmc.isMemberAccessRetryable(err)).to.equal(true);
    });

    it('[CMCMA9] relationship-not-found keeps the server detail (offer-not-found: invite the patient again) on the cause', async function () {
      const refused = apiError('invalid-operation', 'cmc-member-access-relationship-not-found');
      refused.innerObject.data.reason = 'offer-not-found';
      refused.innerObject.data.relationshipAccessId = 'rel-1';
      const conn = makeStubConnection({ handlers: { 'events.create': function () { return { error: refused }; } } });
      let err;
      try { await cmc.requestMemberAccess(conn, { counterparty: PATIENT, streamId: TEAM }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.MEMBER_ACCESS_RELATIONSHIP_NOT_FOUND);
      expect(err.cause.innerObject.data.reason).to.equal('offer-not-found');
      expect(cmc.isMemberAccessRetryable(err)).to.equal(false);
    });

    it('[CMCMA4] a non-CMC API error is rethrown as is', async function () {
      const original = apiError('forbidden');
      const conn = makeStubConnection({ handlers: { 'events.create': function () { return { error: original }; } } });
      let err;
      try { await cmc.requestMemberAccess(conn, { counterparty: PATIENT, streamId: TEAM }); } catch (e) { err = e; }
      expect(err).to.equal(original);
    });

    it('[CMCMA5] a failed trigger throws CmcError with failure.reason; only in-flight and peer-unreachable are retryable', async function () {
      async function failWith (reason) {
        const conn = makeStubConnection({
          handlers: {
            'events.create': function () {
              return { event: { id: 'mint-f', content: { status: 'failed', failure: { reason, detail: { peerErrorId: 'forbidden', httpStatus: 403 } } } } };
            }
          }
        });
        try { await cmc.requestMemberAccess(conn, { counterparty: PATIENT, streamId: TEAM }); } catch (e) { return e; }
        throw new Error('expected a rejection');
      }
      const notDelegable = await failWith('cmc-member-access-grant-not-delegable');
      expect(notDelegable).to.be.instanceOf(cmc.CmcError);
      expect(notDelegable.id).to.equal('cmc-member-access-grant-not-delegable');
      expect(notDelegable.cause.detail).to.deep.equal({ peerErrorId: 'forbidden', httpStatus: 403 });
      expect(cmc.isMemberAccessRetryable(notDelegable)).to.equal(false);
      expect(cmc.isMemberAccessRetryable(await failWith('cmc-member-access-peer-unreachable'))).to.equal(true);
      expect(cmc.isMemberAccessRetryable(await failWith('cmc-member-access-peer-rejected'))).to.equal(false);
      expect(cmc.isMemberAccessRetryable(null)).to.equal(false);
    });

    it('[CMCMA6] no access and no failure (a core without member access) throws cmc-member-access-unsupported', async function () {
      const conn = makeStubConnection({
        handlers: { 'events.create': function () { return { event: { id: 'mint-old', content: { counterparty: PATIENT } } }; } }
      });
      let err;
      try { await cmc.requestMemberAccess(conn, { counterparty: PATIENT, streamId: TEAM }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-member-access-unsupported');
      expect(err.cause).to.deep.equal({ triggerEventId: 'mint-old', status: undefined });
    });

    it('[CMCMA8] the trigger records an access but the answer has no token: cmc-member-access-token-missing', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.create': function () {
            return { event: { id: 'mint-lost', content: { status: 'completed', memberAccess: { accessId: 'child-9', name: 'n', expires: 1, attribution: 'stamped' } } } };
          }
        }
      });
      let err;
      try { await cmc.requestMemberAccess(conn, { counterparty: PATIENT, streamId: TEAM }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-member-access-token-missing');
      expect(err.cause).to.deep.equal({ triggerEventId: 'mint-lost', accessId: 'child-9' });
    });

    it('[CMCMA7] requires the patient identity and a stream', async function () {
      const conn = makeStubConnection({ handlers: {} });
      for (const params of [{ streamId: TEAM }, { counterparty: PATIENT }, { counterparty: { username: 'p' }, streamId: TEAM }]) {
        let err;
        try { await cmc.requestMemberAccess(conn, params); } catch (e) { err = e; }
        expect(err).to.be.instanceOf(Error);
      }
      expect(conn.calls).to.have.length(0);
    });
  });

  describe('[CMCML] leaveMembership', function () {
    it('[CMCML1] revokes through the back-channel access stamped on the request', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': { event: { id: 'mreq-1', streamIds: [':_cmc:apps:practice'], content: { status: 'accepted', backChannelAccessId: 'bc-1' } } },
          'events.create': function (params) { return { event: { id: 'rev-1', content: params.content } }; }
        }
      });
      await cmc.leaveMembership(conn, { inviteEventId: 'mreq-1', reason: { en: 'moving on' }, waitForCompletion: false });
      const create = conn.calls.find(c => c.method === 'events.create');
      expect(create.params.type).to.equal('consent/revoke-cmc');
      expect(create.params.streamIds).to.deep.equal([':_cmc:apps:practice']);
      expect(create.params.content).to.deep.equal({ accessId: 'bc-1', reason: { en: 'moving on' } });
    });

    it('[CMCML3] before acceptance: a clear CmcError, nothing written', async function () {
      const conn = makeStubConnection({
        handlers: {
          'events.getOne': { event: { id: 'mreq-3', streamIds: [':_cmc:apps:practice'], content: { status: 'pending', capabilityExpiresAt: 1800000000 } } }
        }
      });
      let err;
      try { await cmc.leaveMembership(conn, { inviteEventId: 'mreq-3' }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-capability-invalid');
      expect(err.message).to.match(/not accepted/);
      expect(err.cause).to.include({ inviteEventId: 'mreq-3', expiresAt: 1800000000 });
      expect(conn.calls.map(c => c.method)).to.deep.equal(['events.getOne']);
    });

    it('[CMCML2] takes an access id directly', async function () {
      const conn = makeStubConnection({
        handlers: { 'events.create': function (params) { return { event: { id: 'rev-2', content: params.content } }; } }
      });
      await cmc.leaveMembership(conn, { accessId: 'bc-2', scopeStreamId: ':_cmc:apps:practice', waitForCompletion: false });
      expect(conn.calls).to.have.length(1);
      expect(conn.calls[0].params.content).to.deep.equal({ accessId: 'bc-2' });
    });
  });

  describe('[CMCMD] administrator: accept, decline, list, revoke', function () {
    const MEMBERSHIP_OFFER = {
      request: {
        membership: true,
        permissions: [{ streamId: TEAM, level: 'contribute' }, { streamId: ':_cmc:apps:practice:team-b', level: 'contribute' }]
      },
      requesterMeta: { displayName: 'Dr. Who', appId: 'practice' }
    };

    function acceptStub () {
      return makeStubConnection({
        handlers: {
          'events.create': function () { return { event: { id: 'acc-m', content: { status: 'pending', dataGrantAccessId: 'membership-1' } } }; },
          'events.getOne': { event: { id: 'acc-m', content: { status: 'completed', dataGrantAccessId: 'membership-1' } } }
        }
      });
    }

    it('[CMCMD1] acceptMembership grants the chosen teams only, at the requested level', async function () {
      const conn = acceptStub();
      const r = await cmc.acceptMembership(conn, 'https://cap@member.pryv.me/', {
        scopeStreamId: ':_cmc:apps:practice',
        grantedScopes: [TEAM],
        completionPollIntervalMs: 1,
        pryv: fakePryvWithOffer(MEMBERSHIP_OFFER)
      });
      const create = conn.calls.find(c => c.method === 'events.create');
      expect(create.params.type).to.equal('consent/accept-cmc');
      expect(create.params.streamIds).to.deep.equal([':_cmc:apps:practice']);
      expect(create.params.content.grantedPermissions).to.deep.equal([{ streamId: TEAM, level: 'contribute' }]);
      expect(create.params.content).to.not.have.property('grantedScopes');
      expect(r.acceptEventId).to.equal('acc-m');
      expect(r.membershipAccessId).to.equal('membership-1');
      expect(r.member.displayName).to.equal('Dr. Who');
    });

    it('[CMCMD2] without grantedScopes the whole request is granted', async function () {
      const conn = acceptStub();
      const r = await cmc.acceptMembership(conn, 'https://cap@member.pryv.me/', {
        scopeStreamId: ':_cmc:apps:practice', waitForCompletion: false, pryv: fakePryvWithOffer(MEMBERSHIP_OFFER)
      });
      expect(conn.calls[0].params.content).to.not.have.property('grantedPermissions');
      expect(r.status).to.equal('pending');
      expect(r.membershipAccessId).to.equal('membership-1');
    });

    it('[CMCMD3] refuses an ordinary offer and a team that was not requested, before writing', async function () {
      const conn = acceptStub();
      let err;
      try {
        await cmc.acceptMembership(conn, 'https://cap@x/', {
          scopeStreamId: ':_cmc:apps:practice', pryv: fakePryvWithOffer({ request: { permissions: [] } })
        });
      } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-membership-offer-expected');
      err = null;
      try {
        await cmc.acceptMembership(conn, 'https://cap@x/', {
          scopeStreamId: ':_cmc:apps:practice', grantedScopes: [':_cmc:apps:practice:team-z'], pryv: fakePryvWithOffer(MEMBERSHIP_OFFER)
        });
      } catch (e) { err = e; }
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal('cmc-granted-permissions-not-subset');
      err = null;
      try {
        await cmc.acceptMembership(conn, 'https://cap@x/', {
          scopeStreamId: ':_cmc:apps:practice', grantedScopes: [], pryv: fakePryvWithOffer(MEMBERSHIP_OFFER)
        });
      } catch (e) { err = e; }
      expect(err).to.be.instanceOf(Error);
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCMD4] acceptMembership requires the accept stream', async function () {
      let err;
      try { await cmc.acceptMembership(acceptStub(), 'https://cap@x/', {}); } catch (e) { err = e; }
      expect(err.message).to.match(/acceptMembership: opts.scopeStreamId is required/);
    });

    it('[CMCMD5] declineMembership writes a refusal', async function () {
      const conn = makeStubConnection({ handlers: { 'events.create': { event: { id: 'ref-1' } } } });
      const r = await cmc.declineMembership(conn, 'https://cap@x/', {
        scopeStreamId: ':_cmc:apps:practice', reason: { en: 'unknown' }, pryv: offlinePryvOfferReadFails()
      });
      expect(conn.calls[0].params.type).to.equal('consent/refuse-cmc');
      expect(r).to.deep.equal({ refuseEventId: 'ref-1' });
    });

    it('[CMCMD6] listMembers keeps member accesses and never copies the counterparty endpoint', async function () {
      const conn = makeStubConnection({
        handlers: {
          'accesses.get': {
            accesses: [
              {
                id: 'membership-1',
                created: 1700000000,
                permissions: [
                  { streamId: ':_cmc:inbox', level: 'create-only' },
                  { streamId: TEAM, level: 'contribute' },
                  { streamId: TEAM + ':chats:who--pryv-me', level: 'contribute' }
                ],
                clientData: {
                  cmc: {
                    role: 'member',
                    appCode: 'practice',
                    scopeStreamId: ':_cmc:apps:practice',
                    acceptEventId: 'acc-m',
                    counterparty: { username: 'who', host: 'pryv.me', apiEndpoint: 'https://secret@who.pryv.me/' },
                    membership: { approvedBy: null, requestedScopes: [TEAM, ':_cmc:apps:practice:team-b'] }
                  }
                }
              },
              { id: 'patient-rel', clientData: { cmc: { role: 'counterparty', counterparty: PATIENT } } },
              { id: 'plain-app' }
            ]
          }
        }
      });
      const members = await cmc.listMembers(conn);
      expect(members).to.deep.equal([{
        membershipAccessId: 'membership-1',
        member: { username: 'who', host: 'pryv.me' },
        appCode: 'practice',
        scopeStreamId: ':_cmc:apps:practice',
        scopes: [{ streamId: TEAM, level: 'contribute' }],
        requestedScopes: [TEAM, ':_cmc:apps:practice:team-b'],
        approvedBy: null,
        acceptEventId: 'acc-m',
        created: 1700000000,
        expires: null
      }]);
      expect(JSON.stringify(members)).to.not.include('secret');
    });

    it('[CMCMD6B] listMembers returns the member\'s displayName when the core keeps it, and omits it otherwise', async function () {
      const membership = (id, counterparty) => ({
        id,
        permissions: [{ streamId: TEAM, level: 'contribute' }],
        clientData: { cmc: { role: 'member', appCode: 'practice', counterparty } }
      });
      const conn = makeStubConnection({
        handlers: {
          'accesses.get': {
            accesses: [
              membership('with-name', { username: 'who', host: 'pryv.me', displayName: 'Dr Who', apiEndpoint: 'https://secret@who.pryv.me/' }),
              membership('older', { username: 'old', host: 'pryv.me' }),
              membership('empty-name', { username: 'anon', host: 'pryv.me', displayName: '' })
            ]
          }
        }
      });
      const members = await cmc.listMembers(conn);
      expect(members.map((m) => m.member)).to.deep.equal([
        { username: 'who', host: 'pryv.me', displayName: 'Dr Who' },
        { username: 'old', host: 'pryv.me' },
        { username: 'anon', host: 'pryv.me' }
      ]);
      expect('displayName' in members[1].member).to.equal(false);
      expect(JSON.stringify(members)).to.not.include('secret');
    });

    it('[CMCMD7] revokeMembership writes consent/revoke-cmc for the membership access', async function () {
      const conn = makeStubConnection({ handlers: { 'events.create': function (params) { return { event: { id: 'rev-m', content: params.content } }; } } });
      const r = await cmc.revokeMembership(conn, { membershipAccessId: 'membership-1', scopeStreamId: ':_cmc:apps:practice', reason: { en: 'left the practice' }, waitForCompletion: false });
      expect(conn.calls[0].params).to.deep.equal({
        streamIds: [':_cmc:apps:practice'],
        type: 'consent/revoke-cmc',
        content: { accessId: 'membership-1', reason: { en: 'left the practice' } }
      });
      expect(r).to.deep.equal({ revokeEventId: 'rev-m', status: 'pending' });
      let err;
      try { await cmc.revokeMembership(conn, { membershipAccessId: 'membership-1' }); } catch (e) { err = e; }
      expect(err).to.be.instanceOf(Error);
    });

    describe('[RVMB] revokeMembership waits for the outcome like the other revoke helpers', function () {
      function adminConn (statuses, opts) {
        opts = opts || {};
        let reads = 0;
        return makeStubConnection({
          handlers: {
            'events.create': function (params) {
              if (opts.createError) throw opts.createError;
              return { event: { id: 'rev-m', content: { ...params.content, status: 'pending' } } };
            },
            'events.getOne': function (params) {
              expect(params.id).to.equal('rev-m');
              const s = statuses[Math.min(reads++, statuses.length - 1)];
              return { event: { id: 'rev-m', content: typeof s === 'string' ? { status: s } : s } };
            }
          }
        });
      }
      const PARAMS = { membershipAccessId: 'membership-1', scopeStreamId: ':_cmc:apps:practice', completionPollIntervalMs: 1 };

      it('[RVMB1] resolves { revokeEventId, status: completed } once the trigger completes', async function () {
        const conn = adminConn(['pending', 'completed']);
        expect(await cmc.revokeMembership(conn, PARAMS)).to.deep.equal({ revokeEventId: 'rev-m', status: 'completed' });
        expect(conn.calls.filter(c => c.method === 'events.getOne')).to.have.length(2);
      });

      it('[RVMB2] throws CmcError on a failed trigger (failure reason) and on a write refused with cmc-revoke-forbidden', async function () {
        let err;
        try {
          await cmc.revokeMembership(adminConn([{ status: 'failed', failure: { reason: 'cmc-revoke-delete-failed' } }]), PARAMS);
        } catch (e) { err = e; }
        expect(err).to.be.instanceOf(cmc.CmcError);
        expect(err.id).to.equal(cmc.errorIds.REVOKE_DELETE_FAILED);
        expect(err.cause).to.deep.include({ revokeEventId: 'rev-m', reason: 'cmc-revoke-delete-failed' });
        const apiError = Object.assign(new Error('forbidden'), { innerObject: { id: 'forbidden', data: { id: 'cmc-revoke-forbidden' } } });
        const refused = adminConn([], { createError: apiError });
        err = null;
        try { await cmc.revokeMembership(refused, PARAMS); } catch (e) { err = e; }
        expect(err).to.be.instanceOf(cmc.CmcError);
        expect(err.id).to.equal(cmc.errorIds.REVOKE_FORBIDDEN);
        expect(err.cause).to.equal(apiError);
        expect(refused.calls.map(c => c.method)).to.deep.equal(['events.create']);
      });
    });
  });

  describe('[CMCMS] offboarding sweeps', function () {
    const SWEEP = {
      id: 'sweep-1',
      time: 1700000100,
      streamIds: [':_cmc:apps:practice'],
      content: {
        member: { username: 'who', host: 'pryv.me' },
        membershipAccessId: 'membership-1',
        reason: 'revoke',
        records: [{ relationshipAccessId: 'rel-1', counterparty: PATIENT, childAccessId: 'child-1', expires: 1700086400 }],
        status: 'failed',
        failure: { reason: 'cmc-member-revoke-residual' },
        outcome: [{ childAccessId: 'child-1', result: 'residual', reason: 'cmc-member-access-peer-unreachable' }],
        residuals: [{ counterparty: PATIENT, childAccessId: 'child-1', expires: 1700086400, reason: 'cmc-member-access-peer-unreachable' }]
      }
    };

    it('[CMCMS1] getSweepStatus maps the sweep record', async function () {
      const conn = makeStubConnection({ handlers: { 'events.getOne': { event: SWEEP } } });
      const s = await cmc.getSweepStatus(conn, 'sweep-1');
      expect(conn.calls[0].params).to.deep.equal({ id: 'sweep-1' });
      expect(s.sweepEventId).to.equal('sweep-1');
      expect(s.status).to.equal('failed');
      expect(s.failure.reason).to.equal(cmc.errorIds.MEMBER_REVOKE_RESIDUAL);
      expect(s.residuals).to.have.length(1);
      expect(s.outcome[0].result).to.equal('residual');
      expect(s.scopeStreamId).to.equal(':_cmc:apps:practice');
      expect(s.time).to.equal(1700000100);
    });

    it('[CMCMS2] listSweeps reads member-revoke events, newest first, filtered by membership', async function () {
      const other = { id: 'sweep-2', content: { membershipAccessId: 'membership-2' } };
      const conn = makeStubConnection({ handlers: { 'events.get': { events: [SWEEP, other] } } });
      const r = await cmc.listSweeps(conn, { membershipAccessId: 'membership-1' });
      expect(conn.calls[0].params).to.deep.equal({
        streams: [':_cmc:apps'], types: ['consent/member-revoke-cmc'], limit: 100, sortAscending: false
      });
      expect(r.items.map(s => s.sweepEventId)).to.deep.equal(['sweep-1']);
      expect(r.truncated).to.equal(false);
      // as listMembers gives the id of an updated membership
      const updated = await cmc.listSweeps(conn, { membershipAccessId: 'membership-1:4' });
      expect(updated.items.map(s => s.sweepEventId)).to.deep.equal(['sweep-1']);
      expect((await cmc.listSweeps(conn, { membershipAccessId: 'membership-12:4' })).items).to.deep.equal([]);
      // a sparse record still maps
      const all = await cmc.listSweeps(conn);
      expect(all.items[1]).to.include({ sweepEventId: 'sweep-2', status: 'pending', member: null });
      expect(all.items[1].residuals).to.deep.equal([]);
      expect(all.items[1].uncovered).to.deep.equal([]);
    });

    it('[CMCMS4] getSweepStatus maps uncovered on a sweep narrowed by a team stream deletion', async function () {
      const narrowed = Object.assign({}, SWEEP, {
        id: 'sweep-4',
        streamIds: [':_cmc:apps:practice'],
        content: Object.assign({}, SWEEP.content, {
          reason: 'narrowed', status: 'completed', failure: null, residuals: [], uncovered: [TEAM, 42]
        })
      });
      const conn = makeStubConnection({ handlers: { 'events.getOne': { event: narrowed } } });
      const s = await cmc.getSweepStatus(conn, 'sweep-4');
      expect(s.reason).to.equal('narrowed');
      // non-string entries dropped
      expect(s.uncovered).to.deep.equal([TEAM]);
    });

    it('[CMCMS3] getSweepStatus passes the vanished reason through', async function () {
      const vanished = Object.assign({}, SWEEP, {
        id: 'sweep-3',
        content: Object.assign({}, SWEEP.content, { reason: 'vanished', status: 'completed', failure: null, residuals: [] })
      });
      const conn = makeStubConnection({ handlers: { 'events.getOne': { event: vanished } } });
      const s = await cmc.getSweepStatus(conn, 'sweep-3');
      expect(s.reason).to.equal('vanished');
      expect(s.status).to.equal('completed');
    });
  });
});

describe('[CMCRH] @pryv/cmc relationship reach', function () {
  /** A `pryv` module whose capability connection reads one offer with `request`. */
  function pryvWithOffer (request) {
    const stub = {
      apiOne: async function (method, _params, expectedKey) {
        if (method === 'events.get') {
          return { events: [{ id: 'offer-1', content: { request } }] }[expectedKey];
        }
        throw new Error('unexpected method: ' + method);
      },
      service: { info: async () => ({ api: 'https://{username}.example.com/' }) },
      accessInfo: async () => ({ user: { username: 'practice' }, clientData: { cmc: { capability: { mode: 'single-use', state: 'open' } } } })
    };
    return {
      Connection: function () { return stub; },
      utils: { decomposeAPIEndpoint: () => ({ username: 'practice', host: 'example.com' }) }
    };
  }
  const REACH_OFFER = { permissions: [{ streamId: 'diary', level: 'read' }], accessType: 'app', features: { reach: true } };
  function acceptConn () {
    return makeStubConnection({
      handlers: {
        'events.create': function (params) {
          return { event: { id: 'acc-r', streamIds: params.streamIds, content: { status: 'pending' } } };
        }
      }
    });
  }
  function acceptContent (conn) {
    const creates = conn.calls.filter((c) => c.method === 'events.create');
    expect(creates).to.have.length(1);
    expect(creates[0].params.type).to.equal('consent/accept-cmc');
    return creates[0].params.content;
  }
  async function rejection (promise) {
    try {
      await promise;
    } catch (e) {
      return e;
    }
    return null;
  }

  describe('[CMCRHA] acceptInvite opts.features.reach', function () {
    it('[CMCRHA1] sends features.reach: true when asked and offered', async function () {
      const conn = acceptConn();
      await cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:my-app', waitForCompletion: false, features: { reach: true }, pryv: pryvWithOffer(REACH_OFFER)
      });
      expect(acceptContent(conn).features).to.deep.equal({ chat: true, systemMessaging: true, reach: true });
    });

    it('[CMCRHA2] sends no reach key when not asked, even though the offer carries it', async function () {
      const conn = acceptConn();
      await cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:my-app', waitForCompletion: false, pryv: pryvWithOffer(REACH_OFFER)
      });
      expect(acceptContent(conn).features).to.deep.equal({ chat: true, systemMessaging: true });
    });

    it('[CMCRHA3] reach: false sends no reach key (silence is false on the server)', async function () {
      const conn = acceptConn();
      await cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:my-app', waitForCompletion: false, features: { reach: false }, pryv: pryvWithOffer(REACH_OFFER)
      });
      expect(acceptContent(conn).features).to.not.have.property('reach');
    });

    it('[CMCRHA4] keeps the offer\'s chat / systemMessaging narrowing beside reach', async function () {
      const conn = acceptConn();
      const request = Object.assign({}, REACH_OFFER, { features: { reach: true, chat: false } });
      await cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:my-app', waitForCompletion: false, features: { reach: true }, pryv: pryvWithOffer(request)
      });
      expect(acceptContent(conn).features).to.deep.equal({ chat: false, systemMessaging: true, reach: true });
    });

    const refusals = [
      ['[CMCRHA5] the offer does not offer reach', { permissions: [], accessType: 'app' }],
      ['[CMCRHA6] the offer says reach: false', { permissions: [], accessType: 'app', features: { reach: false } }],
      ['[CMCRHA7] the invite is not delegable (accessType shared)', { permissions: [], features: { reach: true } }]
    ];
    for (const [title, request] of refusals) {
      it(title + ': throws cmc-reach-not-offered and writes nothing', async function () {
        const conn = acceptConn();
        const err = await rejection(cmc.acceptInvite(conn, 'https://c@x/', {
          scopeStreamId: ':_cmc:apps:my-app', features: { reach: true }, pryv: pryvWithOffer(request)
        }));
        expect(err).to.be.instanceOf(cmc.CmcError);
        expect(err.id).to.equal(cmc.errorIds.REACH_NOT_OFFERED);
        expect(err.id).to.equal('cmc-reach-not-offered');
        expect(conn.calls).to.have.length(0);
      });
    }

    it('[CMCRHA8] a membership offer: acceptMembership and acceptInvite refuse reach, nothing written', async function () {
      const membership = { permissions: [{ streamId: ':_cmc:apps:practice:team', level: 'read' }], membership: true, accessType: 'app', features: { reach: true } };
      const conn = acceptConn();
      const viaMembership = await rejection(cmc.acceptMembership(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:practice', features: { reach: true }, pryv: pryvWithOffer(membership)
      }));
      expect(viaMembership).to.be.instanceOf(cmc.CmcError);
      expect(viaMembership.id).to.equal(cmc.errorIds.REACH_NOT_OFFERED);
      expect(viaMembership.message).to.contain('membership');
      const viaInvite = await rejection(cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:practice', features: { reach: true }, pryv: pryvWithOffer(membership)
      }));
      expect(viaInvite.id).to.equal(cmc.errorIds.REACH_NOT_OFFERED);
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCRHA9] an offer that could not be read: reach cannot be confirmed, refused before writing', async function () {
      const conn = acceptConn();
      const err = await rejection(cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:my-app', features: { reach: true }, pryv: offlinePryvOfferReadFails()
      }));
      expect(err.id).to.equal(cmc.errorIds.REACH_NOT_OFFERED);
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCRHA10] a non-boolean reach is a usage error', async function () {
      const conn = acceptConn();
      const err = await rejection(cmc.acceptInvite(conn, 'https://c@x/', {
        scopeStreamId: ':_cmc:apps:my-app', features: { reach: 'yes' }, pryv: pryvWithOffer(REACH_OFFER)
      }));
      expect(err).to.be.instanceOf(Error);
      expect(err.message).to.contain('opts.features.reach must be a boolean');
      expect(conn.calls).to.have.length(0);
    });

    it('[CMCRHA11] readOffer reports the offered reach', async function () {
      const offer = await cmc.readOffer('https://c@x/', { pryv: pryvWithOffer(REACH_OFFER) });
      expect(offer.features).to.deep.equal({ reach: true });
      expect(offer.accessType).to.equal('app');
    });
  });

  describe('[CMCRHO] turnReachOff', function () {
    const SCOPE = ':_cmc:apps:my-app';
    const SLUG = cmc.counterpartySlug({ username: 'practice', host: 'example.com' });
    const COLLECTOR = cmc.collectorStreamUnder(SCOPE, SLUG);
    function offConn (finalContent) {
      return makeStubConnection({
        handlers: {
          'events.create': function (params) {
            return { event: { id: 'off-1', streamIds: params.streamIds, type: params.type, content: Object.assign({ status: 'pending' }, params.content) } };
          },
          'events.getOne': function () {
            return { event: { id: 'off-1', content: finalContent } };
          }
        }
      });
    }

    it('[CMCRHO1] posts consent/scope-update-cmc with exactly features { reach: false } on the collectors stream', async function () {
      const conn = offConn({ status: 'completed', applied: true, accessId: 'grant-1', features: { reach: false } });
      const r = await cmc.turnReachOff(conn, { scopeStreamId: SCOPE, peerSlug: SLUG, completionPollIntervalMs: 1 });
      const create = conn.calls[0];
      expect(create.method).to.equal('events.create');
      expect(create.params).to.deep.equal({
        streamIds: [':_cmc:apps:my-app:collectors:practice--example-com'],
        type: 'consent/scope-update-cmc',
        content: { features: { reach: false } }
      });
      expect(r).to.deep.equal({
        updateEventId: 'off-1',
        status: 'completed',
        reachOff: true,
        dataGrantAccessId: 'grant-1',
        dataGrantAccessRef: null,
        peerNotified: true
      });
    });

    it('[CMCRHO2] takes the collectors stream id directly, with an accessId and newPermissions', async function () {
      const perms = [{ streamId: 'diary', level: 'read' }];
      const conn = offConn({ status: 'completed', applied: true, accessId: 'grant-1', accessRef: 'grant-1:3', newPermissions: perms });
      const r = await cmc.turnReachOff(conn, { collectorStreamId: COLLECTOR, accessId: 'grant-1:2', newPermissions: perms, completionPollIntervalMs: 1 });
      expect(conn.calls[0].params.streamIds).to.deep.equal([COLLECTOR]);
      expect(conn.calls[0].params.content).to.deep.equal({ features: { reach: false }, accessId: 'grant-1:2', newPermissions: perms });
      expect(r.dataGrantAccessRef).to.equal('grant-1:3');
      expect(r.newPermissions).to.deep.equal(perms);
    });

    it('[CMCRHO3] children left: returned as a state, reach already off, server retrying; not thrown', async function () {
      const conn = offConn({
        status: 'failed',
        features: { reach: false },
        failure: { reason: 'cmc-scope-update-reach-children-left', detail: { accessId: 'grant-1', accessIds: ['child-a', 'child-b'] } }
      });
      const r = await cmc.turnReachOff(conn, { scopeStreamId: SCOPE, peerSlug: SLUG, completionPollIntervalMs: 1 });
      expect(r).to.deep.equal({
        updateEventId: 'off-1',
        status: 'failed',
        reachOff: true,
        dataGrantAccessId: 'grant-1',
        dataGrantAccessRef: null,
        peerNotified: false,
        childrenLeft: ['child-a', 'child-b'],
        retrying: true
      });
      expect(conn.calls.filter((c) => c.method === 'events.create')).to.have.length(1);
    });

    it('[CMCRHO4] applied but the requesting core not told: peerNotified false with deliveryFailure', async function () {
      const failure = { reason: 'cmc-handler-delivery-failed' };
      const conn = offConn({ status: 'failed', applied: true, accessId: 'grant-1', failure });
      const r = await cmc.turnReachOff(conn, { collectorStreamId: COLLECTOR, completionPollIntervalMs: 1 });
      expect(r.reachOff).to.equal(true);
      expect(r.peerNotified).to.equal(false);
      expect(r.deliveryFailure).to.deep.equal(failure);
    });

    it('[CMCRHO5] other failures throw CmcError with the server reason', async function () {
      const conn = offConn({ status: 'failed', failure: { reason: 'cmc-scope-update-feature-refused', detail: { accessId: 'copy-1' } } });
      const err = await rejection(cmc.turnReachOff(conn, { collectorStreamId: COLLECTOR, completionPollIntervalMs: 1 }));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.SCOPE_UPDATE_FEATURE_REFUSED);
    });

    it('[CMCRHO6] completed without applied: cmc-scope-update-not-applied', async function () {
      const conn = offConn({ status: 'completed' });
      const err = await rejection(cmc.turnReachOff(conn, { collectorStreamId: COLLECTOR, completionPollIntervalMs: 1 }));
      expect(err.id).to.equal(cmc.errorIds.SCOPE_UPDATE_NOT_APPLIED);
    });

    it('[CMCRHO7] waitForCompletion false returns right after the write', async function () {
      const conn = offConn({ status: 'completed', applied: true });
      const r = await cmc.turnReachOff(conn, { collectorStreamId: COLLECTOR, waitForCompletion: false });
      expect(r).to.deep.equal({ updateEventId: 'off-1', status: 'pending' });
      expect(conn.calls).to.have.length(1);
    });

    it('[CMCRHO8] refuses a missing or non-collectors stream before writing', async function () {
      const conn = offConn({});
      expect(await rejection(cmc.turnReachOff(conn, {}))).to.be.instanceOf(Error);
      expect(await rejection(cmc.turnReachOff(conn, { scopeStreamId: SCOPE }))).to.be.instanceOf(Error);
      expect(await rejection(cmc.turnReachOff(conn, { collectorStreamId: cmc.chatStreamUnder(SCOPE, SLUG) }))).to.be.instanceOf(Error);
      expect(await rejection(cmc.turnReachOff(conn))).to.be.instanceOf(Error);
      expect(conn.calls).to.have.length(0);
    });
  });

  describe('[CMCRHI] reachId', function () {
    const REL_ID = 'cmcrl_' + '0123456789abcdef'.repeat(2);
    const ENTRY = { id: 'p' + 'a'.repeat(26), scope: 'g' + 'b'.repeat(26), reach: true, sameCore: false };
    /** An API error as `conn.apiOne` throws it: the server's error on `innerObject`. */
    function apiError (id, data) {
      const inner = { id, message: 'server says ' + id };
      if (data !== undefined) inner.data = data;
      return Object.assign(new Error('Error for api method: "cmc.reachId" >> ' + id), { innerObject: inner });
    }
    function idConn (answer) {
      return makeStubConnection({ handlers: { 'cmc.reachId': answer } });
    }

    it('[CMCRHI1] calls cmc.reachId with the record id and resolves the entry\'s four fields', async function () {
      const conn = idConn({ entry: Object.assign({ extra: 'dropped' }, ENTRY) });
      const r = await cmc.reachId(conn, REL_ID);
      expect(conn.calls).to.deep.equal([{ method: 'cmc.reachId', params: { relationshipEventId: REL_ID }, expectedKey: 'entry' }]);
      expect(r).to.deep.equal(ENTRY);
    });

    it('[CMCRHI2] the core\'s one refusal (404 unknown-resource) resolves null', async function () {
      const conn = idConn({ error: apiError('unknown-resource') });
      expect(await cmc.reachId(conn, REL_ID + '_2')).to.equal(null);
      expect(conn.calls).to.have.length(1);
    });

    it('[CMCRHI3] reach off on the core: CmcError cmc-reach-disabled, the API error as cause', async function () {
      const err0 = apiError('invalid-operation', { id: 'cmc-reach-disabled' });
      const err = await rejection(cmc.reachId(idConn({ error: err0 }), REL_ID));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.REACH_DISABLED);
      expect(err.cause).to.equal(err0);
    });

    it('[CMCRHI4] budget spent: CmcError cmc-reach-rate-limited, the wait on cause.innerObject.data', async function () {
      const err = await rejection(cmc.reachId(idConn({ error: apiError('too-many-requests', { retryAfterSeconds: 7, id: 'cmc-reach-rate-limited' }) }), REL_ID));
      expect(err).to.be.instanceOf(cmc.CmcError);
      expect(err.id).to.equal(cmc.errorIds.REACH_RATE_LIMITED);
      expect(err.cause.innerObject.data.retryAfterSeconds).to.equal(7);
    });

    it('[CMCRHI5] other errors are thrown as is: invalid-method (older core), invalid-parameters-format', async function () {
      for (const id of ['invalid-method', 'invalid-parameters-format']) {
        const err0 = apiError(id);
        const err = await rejection(cmc.reachId(idConn({ error: err0 }), REL_ID));
        expect(err).to.equal(err0);
        expect(err).to.not.be.instanceOf(cmc.CmcError);
      }
    });

    it('[CMCRHI6] a missing or non-string id is a usage error, nothing called', async function () {
      const conn = idConn({ entry: ENTRY });
      for (const bad of [undefined, null, '', 42, { relationshipEventId: REL_ID }]) {
        const err = await rejection(cmc.reachId(conn, bad));
        expect(err).to.be.instanceOf(Error);
        expect(err).to.not.be.instanceOf(cmc.CmcError);
        expect(err.message).to.contain('reachId: relationshipEventId must be a non-empty string');
      }
      expect(conn.calls).to.have.length(0);
    });
  });

  it('[CMCRHE] errorIds mirror the server\'s reach ids', function () {
    expect(cmc.errorIds.SCOPE_UPDATE_FEATURE_REFUSED).to.equal('cmc-scope-update-feature-refused');
    expect(cmc.errorIds.SCOPE_UPDATE_REACH_CHILDREN_LEFT).to.equal('cmc-scope-update-reach-children-left');
    expect(cmc.errorIds.REACH_FORBIDDEN).to.equal('cmc-reach-forbidden');
    expect(cmc.errorIds.REACH_RATE_LIMITED).to.equal('cmc-reach-rate-limited');
    expect(cmc.errorIds.REACH_STAMP_REFUSED).to.equal('cmc-reach-stamp-refused');
    expect(cmc.errorIds.STAMP_REQUIRED).to.equal('cmc-stamp-required');
    expect(cmc.errorIds.REACH_CHILD_UPDATE_REFUSED).to.equal('cmc-reach-child-update-refused');
  });
});

describe('[AOFR] acceptInvite with an offer already read (opts.offer) and opts.pryv', function () {
  /**
   * A `pryv` module that counts the capability connections it opens and reads
   * one offer with `request` on each.
   */
  function countingPryv (request) {
    const counter = { connections: 0 };
    const stub = {
      apiOne: async function (method, _params, expectedKey) {
        if (method === 'events.get') {
          return { events: [{ id: 'offer-1', content: { request } }] }[expectedKey];
        }
        throw new Error('unexpected method: ' + method);
      },
      service: { info: async () => ({ api: 'https://{username}.example.com/' }) },
      accessInfo: async () => ({ user: { username: 'practice' }, clientData: { cmc: { capability: { mode: 'single-use', state: 'open' } } } })
    };
    counter.pryv = {
      Connection: function () { counter.connections++; return stub; },
      utils: { decomposeAPIEndpoint: () => ({ username: 'practice', host: 'example.com' }) }
    };
    return counter;
  }
  /** A `pryv` module that fails the test if the offer is read at all. */
  function noReadPryv () {
    return { Connection: function () { throw new Error('the offer was read again'); } };
  }
  const REQUEST = { permissions: [{ streamId: 'diary', level: 'read' }], accessType: 'app', features: { chat: true, reach: true } };
  function acceptConn (finalContent) {
    return makeStubConnection({
      handlers: {
        'events.create': function (params) {
          return { event: { id: 'acc-o', streamIds: params.streamIds, content: { status: 'pending' } } };
        },
        'events.getOne': function () {
          return { event: { id: 'acc-o', content: finalContent || { status: 'completed', dataGrantAccessId: 'grant-1' } } };
        }
      }
    });
  }
  function creates (conn) {
    return conn.calls.filter((c) => c.method === 'events.create');
  }
  async function rejection (promise) {
    try {
      await promise;
    } catch (e) {
      return e;
    }
    return null;
  }

  it('[AOFR1] without opts.offer the offer is read once through opts.pryv, as before', async function () {
    const counter = countingPryv(REQUEST);
    const conn = acceptConn();
    const r = await cmc.acceptInvite(conn, 'https://c@x/', { scopeStreamId: ':_cmc:apps:my-app', pryv: counter.pryv });
    expect(counter.connections).to.equal(1);
    expect(r.counterparty.username).to.equal('practice');
    expect(r.dataGrantAccessId).to.equal('grant-1');
  });

  it('[AOFR2] with the offer readOffer returned: no second read, same trigger, counterparty and features', async function () {
    const counter = countingPryv(REQUEST);
    const offer = await cmc.readOffer('https://c@x/', { pryv: counter.pryv });
    expect(counter.connections).to.equal(1);
    const conn = acceptConn();
    const r = await cmc.acceptInvite(conn, 'https://c@x/', {
      scopeStreamId: ':_cmc:apps:my-app', features: { reach: true }, offer, pryv: noReadPryv()
    });
    expect(counter.connections).to.equal(1);
    expect(creates(conn)).to.have.length(1);
    expect(creates(conn)[0].params.content).to.deep.equal({
      capabilityUrl: 'https://c@x/', features: { chat: true, systemMessaging: true, reach: true }
    });
    expect(r.acceptEventId).to.equal('acc-o');
    expect(r.counterparty).to.deep.equal({ username: 'practice', host: 'example.com', displayName: undefined });
    // The offer's own features, as the requester wrote them: no systemMessaging key.
    expect(r.features).to.deep.equal({ chat: true, reach: true });
  });

  it('[AOFR3] the reach check uses the given offer: an offer without reach throws cmc-reach-not-offered, nothing written', async function () {
    const counter = countingPryv({ permissions: [], accessType: 'app' });
    const offer = await cmc.readOffer('https://c@x/', { pryv: counter.pryv });
    const conn = acceptConn();
    const err = await rejection(cmc.acceptInvite(conn, 'https://c@x/', {
      scopeStreamId: ':_cmc:apps:my-app', features: { reach: true }, offer, pryv: noReadPryv()
    }));
    expect(err).to.be.instanceOf(cmc.CmcError);
    expect(err.id).to.equal(cmc.errorIds.REACH_NOT_OFFERED);
    expect(conn.calls).to.have.length(0);
  });

  it('[AOFR4] the capability state and membership checks use the given offer, nothing written', async function () {
    const counter = countingPryv(REQUEST);
    const offer = await cmc.readOffer('https://c@x/', { pryv: counter.pryv });
    const conn = acceptConn();
    const consumed = await rejection(cmc.acceptInvite(conn, 'https://c@x/', {
      scopeStreamId: ':_cmc:apps:my-app', offer: Object.assign({}, offer, { capabilityState: 'consumed' }), pryv: noReadPryv()
    }));
    expect(consumed.id).to.equal(cmc.errorIds.CAPABILITY_CONSUMED);
    const membership = await rejection(cmc.acceptInvite(conn, 'https://c@x/', {
      scopeStreamId: ':_cmc:apps:my-app', features: { reach: true }, offer: Object.assign({}, offer, { membership: true }), pryv: noReadPryv()
    }));
    expect(membership.id).to.equal(cmc.errorIds.REACH_NOT_OFFERED);
    expect(membership.message).to.contain('membership');
    expect(conn.calls).to.have.length(0);
  });

  it('[AOFR5] a stale offer is used as given: the trigger is written and the server decides', async function () {
    const counter = countingPryv(REQUEST);
    const offer = await cmc.readOffer('https://c@x/', { pryv: counter.pryv });
    const conn = acceptConn({ status: 'failed', failure: { reason: cmc.errorIds.CAPABILITY_CONSUMED } });
    const err = await rejection(cmc.acceptInvite(conn, 'https://c@x/', { scopeStreamId: ':_cmc:apps:my-app', offer }));
    expect(creates(conn)).to.have.length(1);
    expect(err).to.be.instanceOf(cmc.CmcError);
    expect(err.id).to.equal(cmc.errorIds.CAPABILITY_CONSUMED);
  });

  it('[AOFR6] an opts.offer that is not an object is a usage error, nothing read or written', async function () {
    for (const offer of ['https://c@x/', true, 3, []]) {
      const conn = acceptConn();
      const err = await rejection(cmc.acceptInvite(conn, 'https://c@x/', { scopeStreamId: ':_cmc:apps:my-app', offer, pryv: noReadPryv() }));
      expect(err).to.be.instanceOf(Error);
      expect(err.message).to.contain('opts.offer must be the object readOffer returned');
      expect(conn.calls).to.have.length(0);
    }
  });

  it('[AOFR7] while waiting, an events.getOne error on the trigger is thrown as is, after the trigger was written', async function () {
    const counter = countingPryv(REQUEST);
    const offer = await cmc.readOffer('https://c@x/', { pryv: counter.pryv });
    const apiError = Object.assign(new Error('Error for api method: "events.getOne" >> unknown-resource: gone'), { innerObject: { id: 'unknown-resource' } });
    const conn = makeStubConnection({
      handlers: {
        'events.create': { event: { id: 'acc-o', content: { status: 'pending' } } },
        'events.getOne': { error: apiError }
      }
    });
    const err = await rejection(cmc.acceptInvite(conn, 'https://c@x/', { scopeStreamId: ':_cmc:apps:my-app', offer }));
    expect(err).to.equal(apiError);
    expect(err).to.not.be.instanceOf(cmc.CmcError);
    expect(creates(conn)).to.have.length(1);
  });
});
