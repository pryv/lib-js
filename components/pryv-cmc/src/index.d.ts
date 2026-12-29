declare module '@pryv/cmc' {
  // --- Namespace constants ---
  export const NS: ':_cmc:';
  export const NS_INBOX: ':_cmc:inbox';
  export const NS_APPS: ':_cmc:apps';
  export const NS_INTERNAL: ':_cmc:_internal';
  export const NS_INTERNAL_RETRIES: ':_cmc:_internal:retries';

  // --- Event types ---
  export const ET_REQUEST: 'consent/request-cmc';
  export const ET_ACCEPT: 'consent/accept-cmc';
  export const ET_REFUSE: 'consent/refuse-cmc';
  export const ET_REVOKE: 'consent/revoke-cmc';
  export const ET_INVALIDATE_LINK: 'consent/invalidate-link-cmc';
  export const ET_SCOPE_REQUEST: 'consent/scope-request-cmc';
  export const ET_SCOPE_UPDATE: 'consent/scope-update-cmc';
  export const ET_CHAT: 'message/chat-cmc';
  export const ET_SYSTEM_ALERT: 'notification/alert-cmc';
  export const ET_SYSTEM_ACK: 'notification/ack-cmc';
  export const ET_SYSTEM_SCOPE_REQUEST: 'consent/scope-request-cmc';
  export const ET_SYSTEM_SCOPE_UPDATE: 'consent/scope-update-cmc';
  /** Written by a member on the group's account: ask for an access on a patient's account. */
  export const ET_MEMBER_ACCESS: 'consent/member-access-cmc';
  /** Written by the server only: the record of an offboarding sweep. */
  export const ET_MEMBER_REVOKE: 'consent/member-revoke-cmc';
  /** Written by the server only: one record per accepted relationship, read with `listRelationships`. */
  export const ET_RELATIONSHIP: 'consent/relationship-cmc';
  export const EVENT_TYPES_LIFECYCLE: readonly string[];
  export const EVENT_TYPES_CHAT: readonly string[];
  export const EVENT_TYPES_SYSTEM: readonly string[];

  // --- Slug helpers ---
  export const SEPARATOR: '--';

  export type CmcActor = {
    username: string;
    host: string;
  };

  export type CmcCounterpartySlugInput = {
    username: string;
    host: string;
  };

  export type CmcParsedCounterpartySlug = {
    username: string;
    /** Host with `.` replaced by `-`. Lossy — store the canonical host alongside if needed. */
    hostSlug: string;
  };

  export type CmcParsedStreamId = {
    appCode: string | null;
    /** The :_cmc:apps:<app-code>[:...] prefix above the chats/collectors segment. */
    scopeStreamId: string;
    counterpartySlug: string;
    counterparty: CmcParsedCounterpartySlug;
  };

  export function slugifyHost(host: string): string;
  /**
   * `<username>--<host-slug>`; in a name, a run of two or more hyphens is written with one more
   * (`ab--cd` on `pryv.me`: `ab---cd--pryv-me`). Never split a slug on `--`: use `parseCounterpartySlug`.
   */
  export function counterpartySlug(params: CmcCounterpartySlugInput): string;
  export function parseCounterpartySlug(slug: string): CmcParsedCounterpartySlug;

  // --- Stream-id builders ---
  export function appScope(appCode: string): string;
  export function chatsParentUnder(scopeStreamId: string): string;
  export function chatStreamUnder(scopeStreamId: string, slug: string): string;
  export function collectorsParentUnder(scopeStreamId: string): string;
  export function collectorStreamUnder(scopeStreamId: string, slug: string): string;

  // --- Classification + parsing ---
  export function isCmcStreamId(streamId: string): boolean;
  export function isAppNestedPluginStream(streamId: string): boolean;
  /**
   * Whether the server refuses `name` as an access name a client gives (`cmc-reserved-access-name`):
   * any `cmc-back-channel-...`, and any `cmc:<x>:<y>@<z>` / `cmc-member:<x>:<y>@<z>`.
   */
  export function isReservedAccessName(name: unknown): boolean;
  export function getAppCode(streamId: string): string | null;
  export function parseChatStreamId(streamId: string): CmcParsedStreamId | null;
  export function parseCollectorStreamId(streamId: string): CmcParsedStreamId | null;

  // --- Error catalogue ---
  export type CmcErrorId =
    | 'cmc-capability-invalid'
    | 'cmc-capability-consumed'
    | 'cmc-capability-invalidated'
    | 'cmc-capability-already-accepted-by-you'
    | 'cmc-capability-timeout'
    | 'cmc-capability-empty'
    | 'cmc-capability-multiple-offers'
    | 'cmc-capability-ttl-out-of-range'
    | 'cmc-capability-no-expiry-not-allowed'
    | 'cmc-capability-request-app-scope-required'
    | 'cmc-capability-request-app-id-invalid'
    | 'cmc-handler-missing-capability-url'
    | 'cmc-handler-offer-missing-capability-id'
    | 'cmc-offer-empty-permissions'
    | 'cmc-handler-wrong-type'
    | 'cmc-handler-threw'
    | 'cmc-handler-offer-read-failed'
    | 'cmc-handler-counterparty-unknown'
    | 'cmc-handler-data-grant-create-failed'
    | 'cmc-handler-data-grant-no-apiendpoint'
    | 'cmc-handler-build-data-grant-failed'
    | 'cmc-back-channel-create-failed'
    | 'cmc-handler-delivery-threw'
    | 'cmc-handler-delivery-rejected'
    | 'cmc-handler-delivery-failed'
    | 'cmc-chat-stream-not-chat'
    | 'cmc-chat-counterparty-access-not-found'
    | 'cmc-chat-no-remote-apiendpoint'
    | 'cmc-chat-no-remote-chat-stream'
    | 'cmc-member-access-not-member'
    | 'cmc-member-access-relationship-not-found'
    | 'cmc-member-access-scope-outside-membership'
    | 'cmc-member-access-permissions-not-subset'
    | 'cmc-member-access-expiry-out-of-range'
    | 'cmc-member-access-rate-limited'
    | 'cmc-member-chat-rate-limited'
    | 'cmc-member-access-in-flight'
    | 'cmc-membership-permissions-invalid'
    | 'cmc-member-stamp-invalid'
    | 'cmc-member-access-grant-not-delegable'
    | 'cmc-member-access-peer-rejected'
    | 'cmc-member-access-peer-unreachable'
    | 'cmc-member-access-membership-gone'
    | 'cmc-member-access-not-retryable'
    | 'cmc-member-revoke-residual'
    | 'cmc-member-channel-not-supported'
    | 'cmc-member-access-unsupported'
    | 'cmc-member-access-token-missing'
    | 'cmc-membership-offer-expected'
    | 'cmc-offer-stream-not-offerable'
    | 'cmc-invalidate-link-scope-mismatch'
    | 'stale-access-id'
    | 'cmc-scope-update-narrowing-incomplete'
    | 'cmc-accept-withdrawn'
    | 'cmc-incoming-accept-superseded'
    | 'cmc-counterparty-unverified'
    | 'cmc-counterparty-verification-unavailable'
    | 'cmc-capability-offer-not-minted'
    | 'cmc-incoming-accept-grant-mismatch'
    | 'cmc-incoming-accept-grant-unreadable'
    | 'cmc-back-channel-endpoint-mismatch'
    | 'cmc-mint-identity-unavailable'
    | 'cmc-protected-stream-grant'
    | 'cmc-counterparty-not-author'
    | 'cmc-counterparty-identity-conflict'
    | 'cmc-capability-destination-refused'
    | 'cmc-handler-destination-refused'
    | 'cmc-counterparty-conflict-check-failed'
    | 'cmc-handler-accept-awaiting-pairing'
    | 'cmc-handler-trigger-unreadable'
    | 'cmc-handler-replaced-grant-delete-failed'
    | 'cmc-handler-writer-unreadable'
    | 'cmc-incoming-accept-back-channel-update-failed'
    | 'cmc-dispatch-handler-failed'
    | 'cmc-dispatch-handler-threw'
    | 'cmc-dispatch-self-identity-failed'
    | 'cmc-capability-access-not-found'
    | 'cmc-invalidate-link-failed'
    | 'cmc-incoming-refuse-missing-capability-id'
    | 'cmc-incoming-accept-wrong-type'
    | 'cmc-incoming-accept-no-granted-apiendpoint'
    | 'cmc-incoming-accept-from-missing'
    | 'cmc-incoming-accept-capability-mismatch'
    | 'cmc-incoming-accept-counterparty-endpoint-mismatch'
    | 'cmc-incoming-accept-scope-lookup-failed'
    | 'cmc-incoming-accept-anchor-stream-create-failed'
    | 'cmc-incoming-accept-age-unreadable'
    | 'cmc-incoming-accept-capability-unreadable'
    | 'cmc-incoming-accept-back-channel-duplicate-but-not-found'
    | 'cmc-incoming-accept-link-claimed'
    | 'cmc-incoming-accept-unfinished'
    | 'cmc-back-channel-wrong-type'
    | 'cmc-back-channel-wrong-stream'
    | 'cmc-back-channel-from-missing'
    | 'cmc-back-channel-no-apiendpoint'
    | 'cmc-back-channel-data-grant-not-found'
    | 'cmc-back-channel-update-failed'
    | 'cmc-back-channel-replace-failed'
    | 'cmc-back-channel-mall-no-get'
    | 'cmc-back-channel-mall-no-update'
    | 'cmc-system-stream-not-collector'
    | 'cmc-system-counterparty-access-not-found'
    | 'cmc-system-no-remote-apiendpoint'
    | 'cmc-system-no-remote-collector-stream'
    | 'cmc-revoke-counterparty-missing'
    | 'cmc-revoke-counterparty-access-not-found'
    | 'cmc-revoke-delivery-threw'
    | 'cmc-invalid-event-content'
    | 'cmc-not-counterparty'
    | 'cmc-event-type-not-allowed'
    | 'cmc-reserved-stream'
    | 'cmc-mint-failed'
    | 'cmc-mint-missing-user'
    | 'cmc-handler-missing-capability-id'
    | 'cmc-verified-email-required'
    | 'cmc-self-accept-forbidden'
    | 'cmc-chat-disabled'
    | 'cmc-system-messaging-disabled'
    | 'cmc-clientdata-cmc-forbidden'
    | 'cmc-reserved-access-name'
    | 'cmc-reserved-stream-undeletable'
    | 'cmc-counterparty-identity-missing'
    | 'cmc-scope-request-not-found'
    | 'cmc-scope-request-not-from-peer'
    | 'cmc-scope-request-stream-mismatch'
    | 'cmc-scope-request-expired'
    | 'cmc-scope-request-already-answered'
    | 'cmc-scope-request-invalid'
    | 'cmc-scope-update-target-not-counterparty'
    | 'cmc-scope-update-nothing-to-apply'
    | 'cmc-scope-update-local-apply-failed'
    | 'cmc-scope-update-target-stream-mismatch'
    | 'cmc-scope-update-not-applied'
    | 'cmc-scope-update-outcome-unknown'
    | 'cmc-scope-request-delivery-pending'
    | 'cmc-scope-update-feature-refused'
    | 'cmc-scope-update-reach-children-left'
    | 'cmc-reach-disabled'
    | 'cmc-reach-forbidden'
    | 'cmc-reach-unavailable'
    | 'cmc-reach-scope-required'
    | 'cmc-reach-permissions-not-subset'
    | 'cmc-reach-expiry-out-of-range'
    | 'cmc-reach-rate-limited'
    | 'cmc-reach-in-flight'
    | 'cmc-reach-peer-unreachable'
    | 'cmc-reach-peer-rejected'
    | 'cmc-reach-stamp-refused'
    | 'cmc-reach-stamp-invalid'
    | 'cmc-stamp-required'
    | 'cmc-reach-child-update-refused'
    | 'cmc-reach-not-offered'
    | 'cmc-accept-requires-personal-token'
    | 'cmc-capability-offer-too-large'
    | 'cmc-granted-permissions-not-subset'
    | 'cmc-handler-data-grant-name-conflict'
    | 'cmc-handler-delegation-ended'
    | 'cmc-insufficient-permissions'
    | 'cmc-mandatory-permission-refused'
    | 'cmc-offer-invalid-access-type'
    | 'cmc-offer-invalid-permissions'
    | 'cmc-peer-host-not-allowed'
    | 'cmc-protected-event-write'
    | 'cmc-revoke-delete-failed'
    | 'cmc-revoke-delivery-failed'
    | 'cmc-revoke-forbidden'
    | 'cmc-revoke-no-peer-endpoint'
    | 'cmc-revoke-outcome-unknown'
    | 'cmc-consent-user-choice-not-allowed';

  export const errorIds: {
    readonly CAPABILITY_INVALID: 'cmc-capability-invalid';
    readonly CAPABILITY_CONSUMED: 'cmc-capability-consumed';
    readonly CAPABILITY_INVALIDATED: 'cmc-capability-invalidated';
    readonly CAPABILITY_ALREADY_ACCEPTED_BY_YOU: 'cmc-capability-already-accepted-by-you';
    readonly CAPABILITY_TIMEOUT: 'cmc-capability-timeout';
    readonly CAPABILITY_EMPTY: 'cmc-capability-empty';
    readonly CAPABILITY_MULTIPLE_OFFERS: 'cmc-capability-multiple-offers';
    readonly CAPABILITY_TTL_OUT_OF_RANGE: 'cmc-capability-ttl-out-of-range';
    readonly CAPABILITY_NO_EXPIRY_NOT_ALLOWED: 'cmc-capability-no-expiry-not-allowed';
    readonly CAPABILITY_REQUEST_APP_SCOPE_REQUIRED: 'cmc-capability-request-app-scope-required';
    readonly CAPABILITY_REQUEST_APP_ID_INVALID: 'cmc-capability-request-app-id-invalid';
    readonly HANDLER_MISSING_CAPABILITY_URL: 'cmc-handler-missing-capability-url';
    readonly HANDLER_OFFER_MISSING_CAPABILITY_ID: 'cmc-handler-offer-missing-capability-id';
    readonly OFFER_EMPTY_PERMISSIONS: 'cmc-offer-empty-permissions';
    readonly VERIFIED_EMAIL_REQUIRED: 'cmc-verified-email-required';
    readonly HANDLER_WRONG_TYPE: 'cmc-handler-wrong-type';
    readonly HANDLER_THREW: 'cmc-handler-threw';
    readonly HANDLER_OFFER_READ_FAILED: 'cmc-handler-offer-read-failed';
    readonly HANDLER_COUNTERPARTY_UNKNOWN: 'cmc-handler-counterparty-unknown';
    readonly SELF_ACCEPT_FORBIDDEN: 'cmc-self-accept-forbidden';
    readonly HANDLER_DATA_GRANT_CREATE_FAILED: 'cmc-handler-data-grant-create-failed';
    readonly HANDLER_DATA_GRANT_NO_APIENDPOINT: 'cmc-handler-data-grant-no-apiendpoint';
    readonly HANDLER_BUILD_DATA_GRANT_FAILED: 'cmc-handler-build-data-grant-failed';
    readonly BACK_CHANNEL_CREATE_FAILED: 'cmc-back-channel-create-failed';
    readonly HANDLER_DELIVERY_THREW: 'cmc-handler-delivery-threw';
    readonly HANDLER_DELIVERY_REJECTED: 'cmc-handler-delivery-rejected';
    readonly HANDLER_DELIVERY_FAILED: 'cmc-handler-delivery-failed';
    readonly CHAT_STREAM_NOT_CHAT: 'cmc-chat-stream-not-chat';
    readonly CHAT_COUNTERPARTY_ACCESS_NOT_FOUND: 'cmc-chat-counterparty-access-not-found';
    readonly CHAT_NO_REMOTE_APIENDPOINT: 'cmc-chat-no-remote-apiendpoint';
    readonly CHAT_NO_REMOTE_CHAT_STREAM: 'cmc-chat-no-remote-chat-stream';
    readonly SCOPE_REQUEST_NOT_FOUND: 'cmc-scope-request-not-found';
    readonly SCOPE_REQUEST_NOT_FROM_PEER: 'cmc-scope-request-not-from-peer';
    readonly SCOPE_REQUEST_STREAM_MISMATCH: 'cmc-scope-request-stream-mismatch';
    readonly SCOPE_REQUEST_EXPIRED: 'cmc-scope-request-expired';
    readonly SCOPE_REQUEST_ALREADY_ANSWERED: 'cmc-scope-request-already-answered';
    readonly SCOPE_REQUEST_INVALID: 'cmc-scope-request-invalid';
    readonly SCOPE_UPDATE_TARGET_NOT_COUNTERPARTY: 'cmc-scope-update-target-not-counterparty';
    readonly SCOPE_UPDATE_NOTHING_TO_APPLY: 'cmc-scope-update-nothing-to-apply';
    readonly SCOPE_UPDATE_LOCAL_APPLY_FAILED: 'cmc-scope-update-local-apply-failed';
    /** The answer named the grant by the id of an earlier version of it; read it again. */
    readonly SCOPE_UPDATE_TARGET_STALE: 'stale-access-id';
    /** The grant changed, but accesses made through it could not all be narrowed: not applied, retried by the server; `cause.detail = { accessId, accessIds }`. */
    readonly SCOPE_UPDATE_NARROWING_INCOMPLETE: 'cmc-scope-update-narrowing-incomplete';
    readonly SCOPE_UPDATE_NOT_APPLIED: 'cmc-scope-update-not-applied';
    readonly SCOPE_UPDATE_OUTCOME_UNKNOWN: 'cmc-scope-update-outcome-unknown';
    readonly SCOPE_REQUEST_DELIVERY_PENDING: 'cmc-scope-request-delivery-pending';
    // Relationship reach (open-pryv.io 2.0.0-rc.112)
    /** 400 at write: a scope update set a feature other than `reach: false`; on the trigger: reach turned off from the requesting side. */
    readonly SCOPE_UPDATE_FEATURE_REFUSED: 'cmc-scope-update-feature-refused';
    /** Reach-off trigger `failed`: reach is off on the grant, some reach accesses are not deleted yet (`failure.detail = { accessId, accessIds }`); retried by the server. `turnReachOff` returns it as a state. */
    readonly SCOPE_UPDATE_REACH_CHILDREN_LEFT: 'cmc-scope-update-reach-children-left';
    /** 400: `cmc:reach:enabled` is off on the requesting core. */
    readonly REACH_DISABLED: 'cmc-reach-disabled';
    /** 403: the caller may not reach relationships (no `relationshipReach: allowed`). */
    readonly REACH_FORBIDDEN: 'cmc-reach-forbidden';
    /** 400: this caller cannot reach this entry now (one answer, no detail, on purpose). */
    readonly REACH_UNAVAILABLE: 'cmc-reach-unavailable';
    /** 400: the counterparty is reached in several scopes: name one. */
    readonly REACH_SCOPE_REQUIRED: 'cmc-reach-scope-required';
    /** 400: a permission that is not `read` on a named data stream, or one the grant does not read. */
    readonly REACH_PERMISSIONS_NOT_SUBSET: 'cmc-reach-permissions-not-subset';
    /** 400: `expireAfter` outside the core's bounds. */
    readonly REACH_EXPIRY_OUT_OF_RANGE: 'cmc-reach-expiry-out-of-range';
    /** 429 with `Retry-After`: the principal's budget is spent; `data.reason: 'accepting-core-cap'` (`Retry-After: 60`, from 2.0.0-rc.112): the accepting core holds as many live reach accesses of this relationship as it allows. */
    readonly REACH_RATE_LIMITED: 'cmc-reach-rate-limited';
    /** 429: another call for the same principal and relationship is running. */
    readonly REACH_IN_FLIGHT: 'cmc-reach-in-flight';
    /** 503: the accepting core could not be reached (`Retry-After` when known). */
    readonly REACH_PEER_UNREACHABLE: 'cmc-reach-peer-unreachable';
    /** 502: the accepting core refused (`data: { peerErrorId, httpStatus }`). */
    readonly REACH_PEER_REJECTED: 'cmc-reach-peer-rejected';
    /** 403 on the accepting core: `data.reason` `'disabled'`, `'reach-off'` or `'too-many'`. */
    readonly REACH_STAMP_REFUSED: 'cmc-reach-stamp-refused';
    /** 400 on the accepting core: the stamped access is not a read-only `shared` access within `maxTtl`. */
    readonly REACH_STAMP_INVALID: 'cmc-reach-stamp-invalid';
    /** 403 on the accepting core: an access created through a grant with reach, without a stamp. */
    readonly STAMP_REQUIRED: 'cmc-stamp-required';
    /** 403 on the accepting core: a reach access's permissions or expiry changed by another access than the personal one. */
    readonly REACH_CHILD_UPDATE_REFUSED: 'cmc-reach-child-update-refused';
    /** Client-side: `acceptInvite` asked for reach on an offer that does not carry it (or a membership, or an unreadable offer); nothing written. */
    readonly REACH_NOT_OFFERED: 'cmc-reach-not-offered';
    readonly HANDLER_MISSING_CAPABILITY_ID: 'cmc-handler-missing-capability-id';
    readonly CHAT_DISABLED: 'cmc-chat-disabled';
    readonly SYSTEM_MESSAGING_DISABLED: 'cmc-system-messaging-disabled';
    readonly CLIENTDATA_CMC_FORBIDDEN: 'cmc-clientdata-cmc-forbidden';
    /**
     * 400 `invalid-operation` (this `data.id`): an access name of the shapes the server gives a
     * relationship's accesses (`isReservedAccessName`), on `accesses.create`, an `accesses.update`
     * changing the name, an accept's `accessName` or `cmcInvites[].accessName`. Also thrown
     * client-side by `acceptInvite`, `acceptMembership` and `requestAcceptUrl`.
     */
    readonly RESERVED_ACCESS_NAME: 'cmc-reserved-access-name';
    readonly RESERVED_STREAM_UNDELETABLE: 'cmc-reserved-stream-undeletable';
    readonly COUNTERPARTY_IDENTITY_MISSING: 'cmc-counterparty-identity-missing';
    readonly ACCEPT_REQUIRES_PERSONAL_TOKEN: 'cmc-accept-requires-personal-token';
    readonly CAPABILITY_OFFER_TOO_LARGE: 'cmc-capability-offer-too-large';
    readonly GRANTED_PERMISSIONS_NOT_SUBSET: 'cmc-granted-permissions-not-subset';
    readonly HANDLER_DATA_GRANT_NAME_CONFLICT: 'cmc-handler-data-grant-name-conflict';
    readonly HANDLER_DELEGATION_ENDED: 'cmc-handler-delegation-ended';
    readonly INSUFFICIENT_PERMISSIONS: 'cmc-insufficient-permissions';
    readonly MANDATORY_PERMISSION_REFUSED: 'cmc-mandatory-permission-refused';
    readonly OFFER_INVALID_ACCESS_TYPE: 'cmc-offer-invalid-access-type';
    readonly OFFER_INVALID_PERMISSIONS: 'cmc-offer-invalid-permissions';
    /** An offer asks a stream the server manages on the accepter's account (inbox, internal subtree, chats / collectors leaf, `:_cmc:apps` root); reported on the accept trigger. */
    readonly OFFER_STREAM_NOT_OFFERABLE: 'cmc-offer-stream-not-offerable';
    /** `consent/invalidate-link-cmc` written on a stream that does not hold the invite it names. */
    readonly INVALIDATE_LINK_SCOPE_MISMATCH: 'cmc-invalidate-link-scope-mismatch';
    /** On the accepter's accept trigger: a queued retry of an accept whose consent ended meanwhile, or that a newer accept for the same counterparty and scope replaced; nothing is minted or delivered, never retried (open-pryv.io 2.0.0-rc.90+). */
    readonly ACCEPT_WITHDRAWN: 'cmc-accept-withdrawn';
    /** Requester side: an accept received before the one the relationship is paired with (a later accept replaced it), refused when retried, never retried (open-pryv.io 2.0.0-rc.90+). */
    readonly INCOMING_ACCEPT_SUPERSEDED: 'cmc-incoming-accept-superseded';
    // Counterparty identity check (open-pryv.io 2.0.0-rc.99)
    /** The counterparty's claimed identity is not the one its endpoint belongs to; `failure.detail = { claimed, endpoint, cause }`. Permanent. */
    readonly COUNTERPARTY_UNVERIFIED: 'cmc-counterparty-unverified';
    /** The named host's service information could not be read; retried. */
    readonly COUNTERPARTY_VERIFICATION_UNAVAILABLE: 'cmc-counterparty-verification-unavailable';
    /** This platform limits its exchanges to listed platforms and the counterparty's is not one of them; `failure.detail = { host, stage }`. Permanent. */
    readonly PEER_HOST_NOT_ALLOWED: 'cmc-peer-host-not-allowed';
    /** The event read through the capability URL is not in that capability's own offer stream. Permanent. */
    readonly CAPABILITY_OFFER_NOT_MINTED: 'cmc-capability-offer-not-minted';
    /** Requester side: the granted access was not minted for this account (`failure.detail.cause`). Permanent. */
    readonly INCOMING_ACCEPT_GRANT_MISMATCH: 'cmc-incoming-accept-grant-mismatch';
    /** Requester side: the granted access could not be checked; retried. */
    readonly INCOMING_ACCEPT_GRANT_UNREADABLE: 'cmc-incoming-accept-grant-unreadable';
    /** Accepter side: a back-channel named another endpoint than the verified one. Permanent. */
    readonly BACK_CHANNEL_ENDPOINT_MISMATCH: 'cmc-back-channel-endpoint-mismatch';
    /** API error on writing an invite: the core could not read its own account's identity; write it again. */
    readonly MINT_IDENTITY_UNAVAILABLE: 'cmc-mint-identity-unavailable';
    readonly PROTECTED_EVENT_WRITE: 'cmc-protected-event-write';
    /** 403: an app or shared access gave a permission under `:_cmc:_internal` on `accesses.create` / `accesses.update`. */
    readonly PROTECTED_STREAM_GRANT: 'cmc-protected-stream-grant';
    /** 403: a counterparty access changed a chat or system message it did not create. */
    readonly COUNTERPARTY_NOT_AUTHOR: 'cmc-counterparty-not-author';
    readonly COUNTERPARTY_IDENTITY_CONFLICT: 'cmc-counterparty-identity-conflict';
    /** The counterparty identity conflict check could not be made; retried. */
    readonly COUNTERPARTY_CONFLICT_CHECK_FAILED: 'cmc-counterparty-conflict-check-failed';
    /** The capability URL may not be called (private or reserved address, http, redirect, oversized answer). */
    readonly CAPABILITY_DESTINATION_REFUSED: 'cmc-capability-destination-refused';
    /** The peer's apiEndpoint may not be called (private or reserved address, http, redirect, oversized answer). */
    readonly HANDLER_DESTINATION_REFUSED: 'cmc-handler-destination-refused';
    /** Accepter side: a redelivered accept awaits its pairing; the grant is kept. Retryable. */
    readonly HANDLER_ACCEPT_AWAITING_PAIRING: 'cmc-handler-accept-awaiting-pairing';
    /** Requester side: an accept whose handling was cut, finished by the retry loop. Retryable. */
    readonly INCOMING_ACCEPT_UNFINISHED: 'cmc-incoming-accept-unfinished';
    /** Requester side: a retried accept found its single-use link claimed by another accept. Retryable. */
    readonly INCOMING_ACCEPT_LINK_CLAIMED: 'cmc-incoming-accept-link-claimed';
    /** Requester side: a retried accept could not read its link or relationships. Retryable. */
    readonly INCOMING_ACCEPT_CAPABILITY_UNREADABLE: 'cmc-incoming-accept-capability-unreadable';
    readonly REVOKE_DELETE_FAILED: 'cmc-revoke-delete-failed';
    readonly REVOKE_DELIVERY_FAILED: 'cmc-revoke-delivery-failed';
    readonly REVOKE_FORBIDDEN: 'cmc-revoke-forbidden';
    readonly REVOKE_NO_PEER_ENDPOINT: 'cmc-revoke-no-peer-endpoint';
    /** Client-side: the token was refused while a revoke helper waited, and the revoke did not name that token's own access; `cause.revokeEventId`. */
    readonly REVOKE_OUTCOME_UNKNOWN: 'cmc-revoke-outcome-unknown';
    readonly SCOPE_UPDATE_TARGET_STREAM_MISMATCH: 'cmc-scope-update-target-stream-mismatch';
    readonly USER_CHOICE_NOT_ALLOWED: 'cmc-consent-user-choice-not-allowed';
    // Group membership: refused at write (`error.data.id`)
    readonly MEMBER_ACCESS_NOT_MEMBER: 'cmc-member-access-not-member';
    readonly MEMBER_ACCESS_RELATIONSHIP_NOT_FOUND: 'cmc-member-access-relationship-not-found';
    readonly MEMBER_ACCESS_SCOPE_OUTSIDE_MEMBERSHIP: 'cmc-member-access-scope-outside-membership';
    readonly MEMBER_ACCESS_PERMISSIONS_NOT_SUBSET: 'cmc-member-access-permissions-not-subset';
    readonly MEMBER_ACCESS_EXPIRY_OUT_OF_RANGE: 'cmc-member-access-expiry-out-of-range';
    readonly MEMBER_ACCESS_RATE_LIMITED: 'cmc-member-access-rate-limited';
    /** A member's chat replies past the core's per-membership budget: HTTP 429 with `Retry-After`. */
    readonly MEMBER_CHAT_RATE_LIMITED: 'cmc-member-chat-rate-limited';
    readonly MEMBER_ACCESS_IN_FLIGHT: 'cmc-member-access-in-flight';
    readonly MEMBERSHIP_PERMISSIONS_INVALID: 'cmc-membership-permissions-invalid';
    readonly MEMBER_STAMP_INVALID: 'cmc-member-stamp-invalid';
    // Group membership: recorded on the trigger (`content.failure.reason`)
    readonly MEMBER_ACCESS_GRANT_NOT_DELEGABLE: 'cmc-member-access-grant-not-delegable';
    readonly MEMBER_ACCESS_PEER_REJECTED: 'cmc-member-access-peer-rejected';
    readonly MEMBER_ACCESS_PEER_UNREACHABLE: 'cmc-member-access-peer-unreachable';
    readonly MEMBER_ACCESS_MEMBERSHIP_GONE: 'cmc-member-access-membership-gone';
    readonly MEMBER_ACCESS_NOT_RETRYABLE: 'cmc-member-access-not-retryable';
    readonly MEMBER_REVOKE_RESIDUAL: 'cmc-member-revoke-residual';
    readonly MEMBER_CHANNEL_NOT_SUPPORTED: 'cmc-member-channel-not-supported';
    /** Client-side: the group's core answered without a member access and without a failure. */
    readonly MEMBER_ACCESS_UNSUPPORTED: 'cmc-member-access-unsupported';
    /** Client-side: the core created the access but the answer arrived without the token; ask again. */
    readonly MEMBER_ACCESS_TOKEN_MISSING: 'cmc-member-access-token-missing';
    /** Client-side: `acceptMembership` was given an ordinary offer. */
    readonly MEMBERSHIP_OFFER_EXPECTED: 'cmc-membership-offer-expected';
    readonly HANDLER_TRIGGER_UNREADABLE: 'cmc-handler-trigger-unreadable';
    readonly HANDLER_REPLACED_GRANT_DELETE_FAILED: 'cmc-handler-replaced-grant-delete-failed';
    readonly HANDLER_WRITER_UNREADABLE: 'cmc-handler-writer-unreadable';
    readonly DISPATCH_HANDLER_FAILED: 'cmc-dispatch-handler-failed';
    readonly DISPATCH_HANDLER_THREW: 'cmc-dispatch-handler-threw';
    readonly DISPATCH_SELF_IDENTITY_FAILED: 'cmc-dispatch-self-identity-failed';
    /** The capability an invalidate-link trigger (or a refuse delivered through an invite link) names is not held by the account. Permanent. Cores up to open-pryv.io 2.0.0-rc.101 recorded `capability-access-not-found`. */
    readonly CAPABILITY_ACCESS_NOT_FOUND: 'cmc-capability-access-not-found';
    /** The capability could not be flipped to `invalidated` (`failure.detail.cause`); the link stays open. */
    readonly INVALIDATE_LINK_FAILED: 'cmc-invalidate-link-failed';
    readonly INCOMING_REFUSE_MISSING_CAPABILITY_ID: 'cmc-incoming-refuse-missing-capability-id';
    readonly INCOMING_ACCEPT_WRONG_TYPE: 'cmc-incoming-accept-wrong-type';
    readonly INCOMING_ACCEPT_NO_GRANTED_APIENDPOINT: 'cmc-incoming-accept-no-granted-apiendpoint';
    readonly INCOMING_ACCEPT_FROM_MISSING: 'cmc-incoming-accept-from-missing';
    readonly INCOMING_ACCEPT_CAPABILITY_MISMATCH: 'cmc-incoming-accept-capability-mismatch';
    readonly INCOMING_ACCEPT_COUNTERPARTY_ENDPOINT_MISMATCH: 'cmc-incoming-accept-counterparty-endpoint-mismatch';
    readonly INCOMING_ACCEPT_SCOPE_LOOKUP_FAILED: 'cmc-incoming-accept-scope-lookup-failed';
    readonly INCOMING_ACCEPT_ANCHOR_STREAM_CREATE_FAILED: 'cmc-incoming-accept-anchor-stream-create-failed';
    readonly INCOMING_ACCEPT_AGE_UNREADABLE: 'cmc-incoming-accept-age-unreadable';
    readonly INCOMING_ACCEPT_BACK_CHANNEL_UPDATE_FAILED: 'cmc-incoming-accept-back-channel-update-failed';
    readonly INCOMING_ACCEPT_BACK_CHANNEL_DUPLICATE_BUT_NOT_FOUND: 'cmc-incoming-accept-back-channel-duplicate-but-not-found';
    readonly BACK_CHANNEL_WRONG_TYPE: 'cmc-back-channel-wrong-type';
    readonly BACK_CHANNEL_WRONG_STREAM: 'cmc-back-channel-wrong-stream';
    readonly BACK_CHANNEL_FROM_MISSING: 'cmc-back-channel-from-missing';
    readonly BACK_CHANNEL_NO_APIENDPOINT: 'cmc-back-channel-no-apiendpoint';
    readonly BACK_CHANNEL_DATA_GRANT_NOT_FOUND: 'cmc-back-channel-data-grant-not-found';
    readonly BACK_CHANNEL_UPDATE_FAILED: 'cmc-back-channel-update-failed';
    readonly BACK_CHANNEL_REPLACE_FAILED: 'cmc-back-channel-replace-failed';
    readonly BACK_CHANNEL_MALL_NO_GET: 'cmc-back-channel-mall-no-get';
    readonly BACK_CHANNEL_MALL_NO_UPDATE: 'cmc-back-channel-mall-no-update';
    readonly SYSTEM_STREAM_NOT_COLLECTOR: 'cmc-system-stream-not-collector';
    readonly SYSTEM_COUNTERPARTY_ACCESS_NOT_FOUND: 'cmc-system-counterparty-access-not-found';
    readonly SYSTEM_NO_REMOTE_APIENDPOINT: 'cmc-system-no-remote-apiendpoint';
    readonly SYSTEM_NO_REMOTE_COLLECTOR_STREAM: 'cmc-system-no-remote-collector-stream';
    readonly REVOKE_COUNTERPARTY_MISSING: 'cmc-revoke-counterparty-missing';
    readonly REVOKE_COUNTERPARTY_ACCESS_NOT_FOUND: 'cmc-revoke-counterparty-access-not-found';
    readonly REVOKE_DELIVERY_THREW: 'cmc-revoke-delivery-threw';
    // API errors (`error.data.id`) of the server's write hooks
    readonly INVALID_EVENT_CONTENT: 'cmc-invalid-event-content';
    readonly NOT_COUNTERPARTY: 'cmc-not-counterparty';
    /** A write on `:_cmc:inbox` of a type the inbox does not take, or a `consent/refuse-cmc` a relationship access writes anywhere else. */
    readonly EVENT_TYPE_NOT_ALLOWED: 'cmc-event-type-not-allowed';
    readonly RESERVED_STREAM: 'cmc-reserved-stream';
    readonly MINT_FAILED: 'cmc-mint-failed';
    readonly MINT_MISSING_USER: 'cmc-mint-missing-user';
  };

  /** Typed CMC failure surfaced by Level-1 functions. */
  export class CmcError extends Error {
    constructor(message: string, id: CmcErrorId | string, cause?: any);
    readonly name: 'CmcError';
    readonly id: CmcErrorId | string;
    readonly cause?: any;
  }

  // --- Level-1: protocol records ---

  /**
   * What a core reports on the request event. `pending` / `delivered`: still
   * open. Single-use: `accepted`, `refused` (the link is not consumed, it may
   * still be accepted), `revoked`. `invalidated`: withdrawn by the requester
   * (`invalidateCapability`), an open-link invite or, with open-pryv.io
   * 2.0.0-rc.56 and later, a single-use invite nobody accepted; an open-link
   * invite stays `pending` / `delivered` while it accepts joiners. `expired` is
   * derived client-side. `completed` / `failed` are not produced for invites by
   * current cores.
   */
  export type InviteStatus = 'pending' | 'delivered' | 'accepted' | 'completed' | 'refused' | 'revoked' | 'invalidated' | 'expired' | 'failed';
  export type CapabilityMode = 'single-use' | 'open-link';
  /** A capability access's lifecycle state (`clientData.cmc.capability.state`). */
  export type CapabilityState = 'open' | 'consumed' | 'invalidated';
  export type PermissionLevel = 'read' | 'contribute' | 'manage' | 'create-only';
  export type Permission = { streamId: string; level: PermissionLevel };

  /**
   * A permission as it appears in an OFFER, with the consent-layer
   * annotations the server has enforced since 2026-07:
   *
   *   mandatory  `mandatory: true` : the accepter must grant it
   *   opt-out    neither flag      : optional, consent UI pre-selects it
   *   opt-in     `optIn: true`     : optional, consent UI does NOT
   *
   * Both are display/offer-layer only: they are stripped before the
   * data-grant access is minted, so they never appear on a granted
   * permission. Setting both on one entry is rejected.
   */
  export type OfferedPermission = Permission & {
    mandatory?: boolean;
    optIn?: boolean;
  };

  export type InviteRecord = {
    inviteEventId: string;
    capabilityUrl: string | null;
    mode: CapabilityMode;
    status: InviteStatus;
    expiresAt: number | null;
    /** Single-use: who accepted (or refused). Null for open-link: see listInviteAccepters. */
    counterparty?: { username: string; host: string; displayName?: string } | null;
    acceptedAt?: number | null;
    /** Single-use, once accepted: the back-channel access of the relationship. */
    backChannelAccessId?: string | null;
    scopeStreamId: string;
  };

  export type InviteAccepter = {
    username: string;
    host: string;
    acceptedAt: number | null;
    backChannelAccessId: string;
    scopeStreamId: string | null;
  };

  export type RelationshipRecord = {
    acceptEventId: string;
    /**
     * The other side (`content.from`). An accept event written before `from`
     * existed gives `{ apiEndpoint }` (`content.acceptedBy`) instead; null
     * when neither is there.
     */
    counterparty: { username: string; host: string; displayName?: string } | { apiEndpoint: string } | null;
    dataGrantAccessId: string | null;
    backChannelAccessId?: string | null;
    appCode: string | null;
    scopeStreamId: string;
    acceptedAt: number | null;
    /** `reach`: the resolved relationship reach, as the core records it on the accept (from open-pryv.io 2.0.0-rc.112; absent on older accepts). */
    features: { chat: boolean; systemMessaging: boolean; reach?: boolean };
    /**
     * Set by the server when the relationship has ended; null while it is
     * active. Listed only with `includeWithdrawn: true`.
     */
    withdrawal: RelationshipWithdrawal | null;
  };

  /**
   * How a relationship ended, as the server records it on the accept event
   * (`content.withdrawal`). Written by the server only, never overwritten.
   */
  export type RelationshipWithdrawal = {
    /** Seconds since the epoch. */
    at: number;
    /**
     * What ended it: `'accesses.delete'` (the data grant was deleted),
     * `'revoke-cmc'` (a revoke written on this account), `'peer-revoke'`
     * (the counterparty revoked), `'delegation-detach'` (a delegation detach).
     */
    by: 'accesses.delete' | 'revoke-cmc' | 'peer-revoke' | 'delegation-detach' | (string & {});
    /** The data grant that was deleted. */
    accessId?: string;
    /** The revoke event, for `'revoke-cmc'` and `'peer-revoke'`. */
    revokeEventId?: string;
    /** The delegation relationship, for `'delegation-detach'`. */
    relId?: string;
  };

  // --- Level-1: provider side ---

  export function createInvite(conn: any, params: {
    appCode: string;
    scopeStreamId: string;
    displayName: string;
    requestedPermissions: OfferedPermission[];
    /**
     * Default false: the accepter may only grant the whole set or refuse.
     * true lets them grant a subset, except `mandatory` entries.
     */
    allowUserChoice?: boolean;
    /**
     * Default false. true: the accept is refused while the accepting account's
     * primary email address is not proved (`errorIds.VERIFIED_EMAIL_REQUIRED`).
     * `requestedPermissions` must ask `:system:email` at `read`, `mandatory`
     * with `allowUserChoice`. A platform that enforces it has
     * `features.cmcRequireVerifiedEmail` in its service info.
     */
    requireVerifiedEmail?: boolean;
    mode?: CapabilityMode;
    title?: Record<string, string>;
    description?: Record<string, string>;
    consent?: Record<string, string>;
    /**
     * `reach: true` offers relationship reach (open-pryv.io 2.0.0-rc.112): it
     * holds only on a delegable invite (`accessType: 'app'`) whose accept also
     * asks it (`acceptInvite` `opts.features.reach`).
     */
    features?: { chat?: boolean; systemMessaging?: boolean; reach?: boolean };
    /**
     * Unix seconds; omit for the 7-day default. Server bounds: single-use
     * [60s, 30d], open-link at least 60s with no upper bound. `null` (open-link
     * only) requests no expiry; an older core mints the 7-day default instead.
     */
    expiresAt?: number | null;
    /**
     * Access type of the grant minted on accept. Default `'shared'`; `'app'` makes it
     * delegable (the requester may create sub-accesses from it, as group member
     * accesses require).
     */
    accessType?: 'shared' | 'app';
    to?: string | null;
    requesterMeta?: { displayName?: string; appId?: string; appUrl?: string };
  }): Promise<{ inviteEventId: string; capabilityUrl: string; mode: CapabilityMode; expiresAt: number | null }>;

  export function listInvites(conn: any, params?: {
    scopeStreamId?: string;
    limit?: number;
  }): Promise<{ items: InviteRecord[]; truncated: boolean }>;

  export function getInviteStatus(conn: any, inviteEventId: string): Promise<InviteRecord>;

  /** Who has joined an invite and is still joined (needs a token that can list accesses). */
  export function listInviteAccepters(conn: any, params: { inviteEventId: string }): Promise<{ items: InviteAccepter[] }>;

  export type RelationshipState = 'live' | 'ended';

  /**
   * One relationship as the requester's core records it
   * (`consent/relationship-cmc`, written by the server only). Identity and
   * state only: no endpoint, token or access id. Fields a record does not
   * carry are null.
   */
  export type RelationshipRosterEntry = {
    relationshipEventId: string;
    /** The other side (host exact, not a slug). */
    counterparty: CmcActor | null;
    /** `counterpartySlug(counterparty)`: the chats / collectors leaf; null when not slug-safe. */
    peerSlug: string | null;
    scopeStreamId: string | null;
    appCode: string | null;
    /** The request the latest accept answered. */
    inviteEventId: string | null;
    mode: CapabilityMode | null;
    /** True when this account joined `counterparty` (a group). */
    membership: boolean;
    /** `reach`: the relationship reach recorded on the accept; false on a record written before it. */
    features: { chat: boolean; systemMessaging: boolean; reach: boolean } | null;
    /** A value a newer core may write is passed through. */
    state: RelationshipState | (string & {}) | null;
    /** Latest accept (seconds). */
    acceptedAt: number | null;
    endedAt: number | null;
    /** `'self'`: ended on this account; `'counterparty'`: the other side's notice; `'unknown'`: found gone. */
    endedBy: 'self' | 'counterparty' | 'unknown' | (string & {}) | null;
    /** The record's event time: the first accept (seconds). Page back with `toTime`. */
    time: number | null;
  };

  /**
   * The relationship records under a stream (recursive), newest first. Works
   * with a membership connection on the streams it covers. Relationships
   * accepted before the core wrote records have none.
   */
  export function listRelationships(conn: any, params?: {
    scopeStreamId?: string;
    /** Default `'live'`. */
    state?: RelationshipState | 'all';
    /** Events read (default 1000); with a `state` filter fewer may be returned. */
    limit?: number;
    fromTime?: number;
    /** Without `fromTime`, reads from the beginning. */
    toTime?: number;
  }): Promise<{ relationships: RelationshipRosterEntry[]; truncated: boolean }>;

  /**
   * Revoke a relationship (provider side). Two ways to identify the
   * relationship:
   *   1. `{ accessId, scopeStreamId, reason? }` — power-user path.
   *   2. `{ inviteEventId, scopeStreamId?, reason? }` — convenience path;
   *      derives `accessId` from the matching inbox accept event.
   *
   * Waits for the server's outcome by default (see `RevokeCompletionOptions`)
   * and throws `CmcError` when the revoke is refused (`cmc-revoke-forbidden`)
   * or its trigger ends `failed` (`err.id` the failure reason).
   */
  export function revokeRelationship(conn: any, params:
    | ({ accessId: string; scopeStreamId: string; reason?: Record<string, string> } & RevokeCompletionOptions)
    | ({ inviteEventId: string; scopeStreamId?: string; reason?: Record<string, string> } & RevokeCompletionOptions)
  ): Promise<RevokeResult>;

  /** How a revoke helper waits for the server's outcome. */
  export interface RevokeCompletionOptions {
    /** Default `true`: resolve once the trigger is `completed`, throw when it is `failed`. `false`: resolve right after the write (`status: 'pending'`). */
    waitForCompletion?: boolean;
    /** Default 60000. On timeout: `CmcError` `cmc-capability-timeout`, `cause.revokeEventId` (the revoke may still complete). */
    completionTimeoutMs?: number;
    /** Default 300. */
    completionPollIntervalMs?: number;
  }

  /** What a revoke helper resolves with. */
  export interface RevokeResult {
    /** The `consent/revoke-cmc` trigger event. */
    revokeEventId: string;
    /** `'completed'` when waited for (also when the revoke deleted the connection's own access); the write's status (`'pending'`) otherwise. */
    status: string;
  }

  export function invalidateCapability(conn: any, params: {
    inviteEventId: string;
    scopeStreamId?: string;
    reason?: Record<string, string>;
  }): Promise<void>;

  export function proposeScopeUpdate(conn: any, params: {
    collectorStreamId: string;
    newPermissions: OfferedPermission[];
    message?: Record<string, string>;
    expires?: number;
    waitForDelivery?: boolean;
    deliveryTimeoutMs?: number;
    deliveryPollIntervalMs?: number;
  }): Promise<{
    /** Collector-side trigger id. Not answerable by the user. */
    scopeRequestEventId: string;
    /** The request's id on the user's account: what the user side answers. Null when not waiting. */
    remoteScopeRequestEventId: string | null;
    status: string;
  }>;

  // --- Level-1: consumer side ---

  /** An offer as `readOffer` returns it; `acceptInvite` takes it back as `opts.offer`. */
  export interface CmcOffer {
    requester: { username: string | null; host: string; displayName?: string };
    /**
     * The capability's state, read from its access: `'open'`, `'consumed'`
     * (a single-use link already accepted) or `'invalidated'` (withdrawn by
     * the requester). Null when it could not be read. `acceptInvite` and
     * `acceptMembership` throw `cmc-capability-consumed` /
     * `cmc-capability-invalidated` on those states without writing anything.
     */
    capabilityState: CapabilityState | null;
    consent?: Record<string, string>;
    requestedPermissions: OfferedPermission[];
    /** Whether the accepter may grant a subset (default false; always true for a membership). */
    allowUserChoice: boolean;
    /** True when accepting takes a proved primary email address on the accepting account. */
    requireVerifiedEmail: boolean;
    /** `'app'`: the grant would be delegable (the requester may create sub-accesses from it). */
    accessType: 'shared' | 'app';
    /** True when the requester asks to join the accepter's group (see `acceptMembership`). */
    membership: boolean;
    mode: CapabilityMode;
    /** `reach: true`: the offer carries relationship reach (accept with `opts.features.reach`). */
    features: { chat?: boolean; systemMessaging?: boolean; reach?: boolean };
  }

  /** `pryv`: the pryv module used to read the offer (otherwise `require('pryv')`). */
  export function readOffer(capabilityUrl: string, opts?: { pryv?: any }): Promise<CmcOffer>;

  /**
   * Accept an offer. `opts.scopeStreamId` is REQUIRED — must be an
   * `:_cmc:apps:<app>[:...]` stream on the accepter's account. Do not
   * pass `:_cmc:inbox` (which routes through the peer-delivered path).
   */
  /**
   * Requester-side dual of `acceptInvite`'s Phase 2 wait — poll for the
   * accepter's `consent/accept-cmc` arrival on `:_cmc:inbox`. Returns
   * the data the requester needs to actually USE the access (the
   * accepter's data-grant apiEndpoint, the accepter's identity, etc).
   */
  export function waitForAccept(conn: any, opts: {
    fromUsername?: string;
    fromHost?: string;
    appCode?: string;
    sinceTime?: number;
    timeoutMs?: number;
    intervalMs?: number;
  }): Promise<{
    acceptInboxEventId: string;
    grantedAccessApiEndpoint: string | null;
    counterparty: { username: string; host: string } | null;
    features: { chat?: boolean; systemMessaging?: boolean };
  }>;

  export function acceptInvite(conn: any, capabilityUrl: string, opts: {
    scopeStreamId: string;
    extra?: { chat?: boolean; systemMessaging?: boolean };
    /**
     * `reach: true` accepts with relationship reach (open-pryv.io
     * 2.0.0-rc.112). Sent only when asked (never taken from the offer). Throws
     * `cmc-reach-not-offered` without writing anything when the offer does not
     * carry `request.features.reach: true` on an `accessType: 'app'` invite,
     * is a membership, or could not be read. Turn it off with `turnReachOff`.
     */
    features?: { reach?: boolean };
    /**
     * Name of the data grant (default: the server's `cmc:<app-code>:<username>@<host>`). A reserved
     * shape (`isReservedAccessName`) throws `cmc-reserved-access-name` before anything is written.
     */
    accessName?: string;
    /**
     * Grant only this subset of the offer (the offer must allow user choice;
     * `mandatory` entries cannot be left out). Omit to grant the whole offer.
     */
    grantedPermissions?: Permission[];
    /** The pryv module used to read the offer, as `readOffer`'s `opts.pryv` (unused with `offer`). */
    pryv?: any;
    /**
     * The offer `readOffer` returned for this `capabilityUrl`: the capability
     * state, reach and counterparty checks use it as is and the offer is not
     * read again. A stale offer (read before the link was accepted or
     * withdrawn) is the caller's responsibility; the server still enforces
     * every check on the trigger. Omit it to have the offer read here.
     */
    offer?: CmcOffer;
    /**
     * Default true: resolve once the trigger is `completed` (throws `CmcError`
     * with the failure reason on `failed`, `cmc-capability-timeout` after
     * `completionTimeoutMs`). An `events.getOne` error while polling the
     * trigger is thrown as is: the `PryvError` of `conn.apiOne`, not a
     * `CmcError`, with the server's error on `innerObject` (`innerObject.id`,
     * e.g. `unknown-resource`) and in the message. The trigger was already
     * written; its id is not on that error, so a caller that must keep it
     * passes `false` and polls `acceptEventId` itself.
     */
    waitForCompletion?: boolean;
    completionTimeoutMs?: number;
    completionPollIntervalMs?: number;
  }): Promise<
    | CmcAcceptInviteResult & { status: string }
    | CmcAcceptInviteResult
  >;

  export interface CmcAcceptInviteResult {
    acceptEventId: string;
    dataGrantAccessId: string | null;
    counterparty: any;
    /**
     * The offer's own `request.features` as the requester wrote it
     * (`readOffer`'s `features`): keys it left out stay absent, so
     * `systemMessaging` is usually missing and `{ chat, reach }` is typical;
     * `{}` when the offer carries none. Not the set the accept resolved (that
     * one defaults `chat` / `systemMessaging` to true and carries `reach` only
     * when asked: see `listAcceptedRelationships` for what the core recorded).
     * When the offer could not be read: the completed trigger's features.
     * Holds `{ chat?: boolean; systemMessaging?: boolean; reach?: boolean }`;
     * typed `any` so existing callers keep compiling.
     */
    features: any;
  }

  /**
   * Refuse an offer. `opts.scopeStreamId` is REQUIRED — same constraints
   * as `acceptInvite`. Reads the offer first: a link already accepted or
   * withdrawn throws `cmc-capability-consumed` / `cmc-capability-invalidated`
   * without writing anything (an unreadable offer writes the refusal).
   */
  export function refuseInvite(conn: any, capabilityUrl: string, opts: {
    scopeStreamId: string;
    reason?: Record<string, string>;
  }): Promise<{ refuseEventId: string }>;

  /** Revoke from the accepter side; waits and throws like `revokeRelationship`. */
  export function revokeAcceptance(conn: any, params: {
    scopeStreamId: string;
    accessId: string;
    reason?: Record<string, string>;
  } & RevokeCompletionOptions): Promise<RevokeResult>;

  export function listAcceptedRelationships(conn: any, params?: {
    scopeStreamId?: string;
    /**
     * Most relationships returned (default 1000). Accept events left out
     * (failed triggers, and ended relationships unless `includeWithdrawn`)
     * do not count: further pages are read until it is reached.
     */
    limit?: number;
    /**
     * Default false: relationships that have ended (`withdrawal` set) are
     * left out. Needs a core that records withdrawals; on an older one,
     * ended relationships still look active.
     */
    includeWithdrawn?: boolean;
  }): Promise<RelationshipRecord[]>;

  // --- Level-1: cross-direction ---

  /**
   * `sentBy` naming the member's account: what a patient receives from a group
   * in the `member` mode (the default), and what the group's own copy always
   * holds. On the group's copy, `disclosure` and `pseudonym` record what the
   * patient was sent when the group discloses less (cores from the release
   * after open-pryv.io 2.0.0-rc.98).
   */
  export type ChatSentByAccount = CmcActor & {
    /** On the group's copy only: the patient received `{ pseudonym }` (`'pseudonym'`) or no `sentBy` (`'none'`). */
    disclosure?: 'pseudonym' | 'none';
    /** On the group's copy only, with `disclosure: 'pseudonym'`: the pseudonym the patient received. */
    pseudonym?: string;
  };

  /**
   * `sentBy` a patient receives from a group in the `pseudonym` mode: a stable
   * id of the member within the group (`mp_` and 22 base64url characters), the
   * same across the group's patients, never an account.
   */
  export type ChatSentByPseudonym = {
    pseudonym: string;
    username?: never;
    host?: never;
    disclosure?: never;
  };

  /** A group member's reply: its account, or its pseudonym within the group. */
  export type ChatSentBy = ChatSentByAccount | ChatSentByPseudonym;

  /** Content of a `message/chat-cmc` event. */
  export type ChatMessageContent = {
    content: string;
    /** Set by the server on a message that arrived from the counterparty: who sent it. Always the author to show. */
    from?: CmcActor;
    /**
     * A group member's reply: the member who wrote it. Beside a `from` (the
     * group, on the patient's side) it is the sending core's statement, not
     * checked by the receiving core: show it under `from` ("Practice, written
     * by dr-who"), never as the author on its own. Without `from` (the group's
     * side) it is the receiving core's own stamp. Never sent by clients: the
     * server drops a client-supplied value.
     *
     * Do not assume `sentBy.username`: a group may send `{ pseudonym }` (show
     * it as "a team member") or nothing (`sentBy` absent), depending on its
     * `memberAttribution` setting.
     */
    sentBy?: ChatSentBy;
  };

  /**
   * A group member may call it with its membership connection on a patient's
   * chat stream of its teams (cores that relay member chat). Past the core's
   * per-membership budget: HTTP 429, `error.data.id`
   * `'cmc-member-chat-rate-limited'`, `Retry-After`. API errors are thrown as is.
   */
  export function sendChat(conn: any, params: {
    scopeStreamId: string;
    peerSlug: string;
    content: string;
  }): Promise<{ chatEventId: string }>;

  export function sendSystemAlert(conn: any, params: {
    scopeStreamId: string;
    peerSlug: string;
    level?: 'info' | 'warning' | 'critical';
    title: Record<string, string>;
    body: Record<string, string>;
    ackRequired?: boolean;
    ackId?: string;
  }): Promise<{ alertEventId: string }>;

  export function sendSystemAck(conn: any, params: {
    scopeStreamId: string;
    peerSlug: string;
    alertEventId: string;
    ackId: string;
  }): Promise<{ ackEventId: string }>;

  export type CmcScopeUpdateWaitOptions = {
    waitForCompletion?: boolean;
    completionTimeoutMs?: number;
    completionPollIntervalMs?: number;
  };

  export type CmcScopeUpdateAcceptResult = {
    updateAcceptEventId: string;
    /** 'pending' when waitForCompletion is false; the fields below are then absent. */
    status: string;
    dataGrantAccessId?: string | null;
    /** @deprecated same value as dataGrantAccessId. */
    newDataGrantAccessId?: string | null;
    /**
     * The grant's current id (`<id>:<serial>`, the scope update made a new version
     * of it): the id `accesses.update` / `accesses.delete` take. Null from a core
     * up to 2.0.0-rc.99, which did not report it.
     */
    dataGrantAccessRef?: string | null;
    /** The user-facing permission set now in force on the grant. */
    newPermissions?: Permission[];
    /** False when the grant changed but the collector could not be told yet. */
    peerNotified?: boolean;
    deliveryFailure?: { reason: string; detail?: any };
  };

  /** `scopeRequestEventId` is the request's id on this (the user's) account. Throws CmcError when nothing was applied. */
  export function acceptScopeUpdate(conn: any, scopeRequestEventId: string, opts?: {
    scopeStreamId?: string;
  } & CmcScopeUpdateWaitOptions): Promise<CmcScopeUpdateAcceptResult>;

  export function refuseScopeUpdate(conn: any, scopeRequestEventId: string, opts?: {
    scopeStreamId?: string;
    reason?: Record<string, string>;
  } & CmcScopeUpdateWaitOptions): Promise<{
    updateRefuseEventId: string;
    status: string;
    /** False when the refusal is recorded but the collector has not been told yet. */
    peerNotified?: boolean;
    deliveryFailure?: { reason: string; detail?: any };
  }>;

  export type CmcTurnReachOffResult = {
    updateEventId: string;
    /** 'pending' when waitForCompletion is false; the fields below are then absent. */
    status: string;
    /** True once reach is off on the consent grant (also with `childrenLeft`). */
    reachOff?: true;
    dataGrantAccessId?: string | null;
    dataGrantAccessRef?: string | null;
    /** With `newPermissions`: the user-facing permission set now in force. */
    newPermissions?: Permission[];
    /** False when the requesting core has not been told yet. */
    peerNotified?: boolean;
    deliveryFailure?: { reason: string; detail?: any };
    /**
     * Set when the trigger ended `cmc-scope-update-reach-children-left`: reach
     * is off on the grant, these reach accesses are not deleted yet. The core
     * retries by itself (`retrying: true`): do not write the trigger again.
     */
    childrenLeft?: string[];
    retrying?: true;
  };

  /**
   * Accepting side: turn relationship reach off with a
   * `consent/scope-update-cmc` carrying `features: { reach: false }` on the
   * relationship's collectors stream (personal token). Never turns reach on:
   * that takes a new accept of an offer carrying it. Throws CmcError on the
   * other failures.
   */
  export function turnReachOff(conn: any, params: (
    | { collectorStreamId: string; scopeStreamId?: never; peerSlug?: never }
    | { collectorStreamId?: never; scopeStreamId: string; peerSlug: string }
  ) & {
    accessId?: string;
    newPermissions?: Permission[];
  } & CmcScopeUpdateWaitOptions): Promise<CmcTurnReachOffResult>;

  /** The relationship reach ids of one relationship (`reachId`), the values `cmc.reachRoster` gives for it. */
  export type CmcReachIdEntry = {
    /** The counterparty's roster id (`p` + 26 characters), meaningless outside this account. */
    id: string;
    /** The roster scope id (`g` + 26 characters). */
    scope: string;
    /** This side's reach (always true today: a relationship without reach resolves null). */
    reach: boolean;
    /** The counterparty is hosted on this core. */
    sameCore: boolean;
  };

  /**
   * Requesting side: the reach ids of one relationship, named by its record
   * event id (`RelationshipRosterEntry.relationshipEventId`), through the
   * core's `cmc.reachId` (open-pryv.io 2.0.0-rc.114). Any access that reads the
   * record may call it. Resolves null on the core's one refusal (404
   * `unknown-resource`: not found, not readable, a membership, or no reach).
   * Throws `CmcError` `cmc-reach-disabled` / `cmc-reach-rate-limited` (wait
   * `err.cause.innerObject.data.retryAfterSeconds`); other errors as is (the
   * `PryvError` of `conn.apiOne`, e.g. `invalid-method` from an older core).
   */
  export function reachId(conn: any, relationshipEventId: string): Promise<CmcReachIdEntry | null>;

  // --- Group membership ---

  /** Member side: a membership request ready to hand to a group administrator. */
  export type MembershipRequest = {
    inviteEventId: string;
    /** Show as a QR code or link to an administrator, who opens it with `acceptMembership`. */
    capabilityUrl: string;
    mode: CapabilityMode;
    expiresAt: number | null;
    group: CmcActor;
  };

  export function requestMembership(conn: any, params: {
    group: CmcActor;
    /** Team streams on the GROUP's account (`:_cmc:apps:<app>[:<path>]`, not chats/collectors). */
    scopeStreamIds: string[];
    appCode: string;
    /** How the member is shown to the administrator. */
    displayName: string;
    /** Stream on the member's own account where the request is written (default `:_cmc:apps:<appCode>`). */
    scopeStreamId?: string;
    title?: Record<string, string>;
    description?: Record<string, string>;
    consent?: Record<string, string>;
    /**
     * Default `{ chat: false, systemMessaging: true }`. A membership never has chat:
     * the server treats `chat` as false whatever is sent.
     */
    features?: { chat?: boolean; systemMessaging?: boolean };
    expiresAt?: number;
    requesterMeta?: { displayName?: string; appId?: string; appUrl?: string };
  }): Promise<MembershipRequest>;

  export function waitForMembership(conn: any, opts: {
    group: CmcActor;
    appCode?: string;
    sinceTime?: number;
    timeoutMs?: number;
    intervalMs?: number;
  }): Promise<{
    acceptInboxEventId: string;
    /** The member's access on the group's account. Carries a token. */
    membershipApiEndpoint: string | null;
    group: CmcActor | null;
    features: { chat?: boolean; systemMessaging?: boolean };
  }>;

  /** An access on a patient's account, returned once by the group's core. */
  export type MemberAccess = {
    /** The `consent/member-access-cmc` trigger on the group's account. */
    triggerEventId: string | null;
    /** Carries a token: never stored by the server; do not log it. */
    apiEndpoint: string;
    accessId: string;
    name: string;
    /** Seconds since the epoch. */
    expires: number;
    /** `'name-only'`: the patient's core predates the member stamp; only the access name names the member. */
    attribution: 'stamped' | 'name-only';
  };

  export function requestMemberAccess(conn: any, params: {
    /** The patient. */
    counterparty: CmcActor;
    /** Team stream the trigger is written on (default `scopeStreamId`). */
    streamId?: string;
    /** The patient relationship's scope: `streamId` or a stream under it (default `streamId`). */
    scopeStreamId?: string;
    /**
     * Stream permissions only; default: the offer's streams at `read`, or at
     * `create-only` where the offer gives only that, `none` entries skipped
     * (earlier cores ask `read` on every offered stream).
     */
    permissions?: Permission[];
    /** Seconds; bounded by the core (60 s to 7 days by default, 24 h when omitted). */
    expireAfter?: number;
  }): Promise<MemberAccess>;

  /** True for `cmc-member-access-in-flight` and `cmc-member-access-peer-unreachable`: ask again shortly. */
  export function isMemberAccessRetryable(err: unknown): boolean;

  /**
   * Leave a group; waits and throws like `revokeRelationship`. Use a personal
   * token, or (cores that allow it) an app token holding `contribute` or
   * `manage` on the membership's scope stream; otherwise the core refuses
   * with `cmc-revoke-forbidden`.
   */
  export function leaveMembership(conn: any, params:
    | ({ inviteEventId: string; scopeStreamId?: string; reason?: Record<string, string> } & RevokeCompletionOptions)
    | ({ accessId: string; scopeStreamId: string; reason?: Record<string, string> } & RevokeCompletionOptions)
  ): Promise<RevokeResult>;

  export function acceptMembership(conn: any, capabilityUrl: string, opts: {
    /** Group's `:_cmc:apps:<app>[:...]` stream where the accept lands. */
    scopeStreamId: string;
    /** Team stream ids to grant, a subset of those requested (default: all). */
    grantedScopes?: string[];
    /** Name of the membership access; a reserved shape throws `cmc-reserved-access-name`. */
    accessName?: string;
    waitForCompletion?: boolean;
    completionTimeoutMs?: number;
    completionPollIntervalMs?: number;
    pryv?: any;
  }): Promise<{
    acceptEventId: string;
    membershipAccessId: string | null;
    member: { username: string | null; host: string | null; displayName?: string };
    /** Present when `waitForCompletion` is false. */
    status?: string;
  }>;

  /** Decline a membership request: `refuseInvite`, with its state pre-check. */
  export function declineMembership(conn: any, capabilityUrl: string, opts: {
    scopeStreamId: string;
    reason?: Record<string, string>;
  }): Promise<{ refuseEventId: string }>;

  /** Recorded on a membership a delegate of the group account accepted. */
  export type MembershipApprovedBy = {
    delegate: { username: string; hostSlug?: string };
    /** The delegation relationship. */
    relId: string;
  };

  export type MemberRecord = {
    membershipAccessId: string;
    /**
     * Identity of the member. `displayName` is the name the member gave in the
     * membership request, present only when the core keeps it (absent on older
     * memberships and earlier cores).
     */
    member: { username: string | null; host: string | null; displayName?: string };
    appCode: string | null;
    /** Group's stream of the membership relationship (where `revokeMembership` writes). */
    scopeStreamId: string | null;
    /** Team streams the membership holds. */
    scopes: Permission[];
    /** Team streams the member asked for. */
    requestedScopes: string[];
    /** The delegate that approved it; null when the owner did. */
    approvedBy: MembershipApprovedBy | null;
    acceptEventId: string | null;
    created: number | null;
    expires: number | null;
  };

  export function listMembers(conn: any): Promise<MemberRecord[]>;

  /** End a membership; waits and throws like `revokeRelationship` (use the group's personal token). */
  export function revokeMembership(conn: any, params: {
    membershipAccessId: string;
    scopeStreamId: string;
    reason?: Record<string, string>;
  } & RevokeCompletionOptions): Promise<RevokeResult>;

  /** `'vanished'`: the membership access was found gone by the server's periodic check while accesses minted for the member remained. */
  export type SweepReason = 'revoke' | 'accesses.delete' | 'expired' | 'narrowed' | 'detach' | 'account-deleted' | 'vanished';

  /** `'pending'` when the record does not say. */
  export type SweepStatus = 'pending' | 'delivered' | 'completed' | 'failed';

  /** An offboarding sweep (`consent/member-revoke-cmc`), written by the server. */
  export type SweepRecord = {
    sweepEventId: string;
    member: CmcActor | null;
    membershipAccessId: string | null;
    reason: SweepReason | (string & {}) | null;
    status: SweepStatus;
    failure: { reason: string; detail?: any } | null;
    records: Array<{ relationshipAccessId: string; counterparty: CmcActor; childAccessId: string; expires: number }>;
    outcome: Array<{ childAccessId: string; result: 'deleted' | 'absent' | 'residual'; reason?: string }>;
    residuals: Array<{ counterparty: CmcActor; childAccessId: string; expires: number; reason: string }>;
    /** On a `'narrowed'` sweep caused by the deletion of a team stream: the stream(s) deleted (empty otherwise). */
    uncovered: string[];
    scopeStreamId: string | null;
    time: number | null;
  };

  export function getSweepStatus(conn: any, sweepEventId: string): Promise<SweepRecord>;

  export function listSweeps(conn: any, params?: {
    scopeStreamId?: string;
    membershipAccessId?: string;
    limit?: number;
  }): Promise<{ items: SweepRecord[]; truncated: boolean }>;

  // --- Accept hand-off (app-web-user-account) ---

  /**
   * Common shape for both requestAcceptUrl + requestAccept. authUrl is
   * the full `/cmc-accept` URL on the deployed app-web-user-account.
   */
  export type CmcRequestAcceptOptions = {
    authUrl: string;
    pryvApi: string;
    capabilityUrl: string;
    scopeStreamId: string;
    /** Data grant name; a reserved shape (`isReservedAccessName`) throws `cmc-reserved-access-name`. */
    accessName?: string;
    returnUrl?: string;
  };

  export type CmcRequestAcceptResult = {
    ok: boolean;
    acceptEventId?: string;
    reason?: string;
    redirected?: boolean;
  };

  export function requestAcceptUrl(opts: CmcRequestAcceptOptions): string;

  export function requestAccept(
    opts: CmcRequestAcceptOptions & {
      mode?: 'popup' | 'redirect';
      popupFeatures?: string;
      timeoutMs?: number;
      /**
       * Popup mode: also require the result message to come from this origin. Any absolute
       * URL, reduced to its origin (case, trailing slash and default port do not matter);
       * an unparsable value rejects with `cmc-invalid-expected-origin`. Recommended whenever
       * the account app's origin is known.
       */
      expectedOrigin?: string;
    }
  ): Promise<CmcRequestAcceptResult>;

  // --- Scope-update accept hand-off ---

  export type CmcRequestScopeUpdateOptions = {
    authUrl: string;
    pryvApi: string;
    /** The request's id on the user's account (`remoteScopeRequestEventId`). */
    scopeRequestEventId: string;
    scopeStreamId?: string;
    returnUrl?: string;
  };

  export type CmcRequestScopeUpdateResult = {
    ok: boolean;
    updateEventId?: string;
    action?: 'accept' | 'refuse';
    reason?: string;
    redirected?: boolean;
    /** Set by pages that report it: false when the change was applied but the collector not yet told. */
    peerNotified?: boolean;
  };

  export function requestScopeUpdateUrl(opts: CmcRequestScopeUpdateOptions): string;

  export function requestScopeUpdate(
    opts: CmcRequestScopeUpdateOptions & {
      mode?: 'popup' | 'redirect';
      popupFeatures?: string;
      timeoutMs?: number;
      /**
       * Popup mode: also require the result message to come from this origin. Any absolute
       * URL, reduced to its origin (case, trailing slash and default port do not matter);
       * an unparsable value rejects with `cmc-invalid-expected-origin`. Recommended whenever
       * the account app's origin is known.
       */
      expectedOrigin?: string;
    }
  ): Promise<CmcRequestScopeUpdateResult>;

  // --- Revocation arrivals ---

  /**
   * A `consent/revoke-cmc` arrival, keyed on identifiers the RECEIVING account
   * holds. `peerAccessId` is the withdrawing side's own access id and matches
   * nothing locally. `side` and `localAccessId` are null against a server that
   * predates the receiver-side enrichment, or for a relationship too old to
   * carry either stamp; `scopeStreamId` is then what to match on.
   */
  export type CmcRevocationRecord = {
    eventId: string | null;
    from: { username?: string; host?: string } | null;
    reason: Record<string, string> | null;
    side: 'requester' | 'accepter' | null;
    /** The access on THIS account that served the relationship. */
    localAccessId: string | null;
    /** Local accesses the teardown already deleted; their tokens are dead. */
    revokedAccessIds: string[];
    scopeStreamId: string | null;
    inviteEventId: string | null;
    offerEventId: string | null;
    acceptEventId: string | null;
    /** The withdrawing side's access id on THEIR account. Not a local handle. */
    peerAccessId: string | null;
    /** When the withdrawing side issued the revoke (seconds); null against an older peer. */
    revokedAt: number | null;
    /**
     * Set (`'relationship-re-established'`) when the receiving server dropped
     * this late notice because the relationship was re-established since:
     * nothing was torn down. Ignore the arrival and keep your endpoints;
     * `revocationMatches` returns false for it. Null when the notice was acted
     * upon, and against an older server.
     */
    superseded: 'relationship-re-established' | (string & {}) | null;
    time: number | null;
  };

  export function revocationFromEvent(event: any): CmcRevocationRecord;

  /**
   * True when `relationship` is the one the revocation refers to.
   *
   * The most specific identifier the two sides share decides, and nothing falls
   * through past it: `accessId` (vs `localAccessId` or a member of
   * `revokedAccessIds`), then `acceptEventId`, `offerEventId`, `inviteEventId`,
   * `scopeStreamId`. On an OPEN (multi-use) invite link, `inviteEventId` and
   * `scopeStreamId` name the link rather than the subject, so every accepter's
   * relationship shares them: pass the per-relationship `accessId`, or add the
   * `from` filter, when one link serves several subjects.
   *
   * `from` is a filter, not a match: a mismatch returns false before any tier,
   * and agreement alone never proves a match.
   *
   * A superseded record (`record.superseded` set) returns false for every
   * relationship: the notice ended nothing.
   */
  export function revocationMatches(
    record: CmcRevocationRecord,
    relationship: {
      accessId?: string;
      inviteEventId?: string;
      offerEventId?: string;
      acceptEventId?: string;
      scopeStreamId?: string;
      from?: { username?: string; host?: string };
    }
  ): boolean;

  // --- Observation scopes (for use with `new pryv.Monitor(conn, scope)`) ---

  export const scopes: {
    inbox(params?: { appCode?: string }): { streams: string[] };
    chats(params: { appCode?: string; peerSlug?: string; scopeStreamId?: string }): { streams: string[] };
    collectors(params: { appCode?: string; peerSlug?: string; scopeStreamId?: string }): { streams: string[] };
  };
}
