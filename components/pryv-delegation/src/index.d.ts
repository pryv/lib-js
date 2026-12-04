declare module '@pryv/delegation' {
  // --- Relationship status ---
  export type RelationshipStatus = 'invite' | 'active' | 'stale';

  export const STATUS: {
    readonly INVITE: 'invite';
    readonly ACTIVE: 'active';
    readonly STALE: 'stale';
  };

  // --- Error catalogue ---
  export type DelegationErrorId =
    | 'delegation-clientdata-forbidden'
    | 'delegation-managed-resource'
    | 'delegation-reserved-stream'
    | 'delegation-unknown-username'
    | 'delegation-self-not-allowed'
    | 'delegation-delegate-mismatch'
    | 'delegation-already-exists'
    | 'delegation-delivery-failed'
    | 'delegation-genuine-login-required'
    | 'delegation-chain-not-allowed'
    | 'delegation-not-found'
    | 'delegation-invite-expired'
    | 'delegation-not-active'
    | 'delegation-username-taken'
    | 'delegation-invalid-username'
    | 'delegation-unknown-core'
    | 'delegation-creation-failed'
    | 'delegation-personal-token-required'
    | 'delegation-mirror-not-stale'
    | 'delegation-grant-requires-owner'
    | 'delegation-invalid-keep-list'
    | 'delegation-too-many-pending-invites'
    | 'delegation-too-many-accounts-created';

  export const errorIds: {
    readonly CLIENTDATA_FORBIDDEN: 'delegation-clientdata-forbidden';
    readonly MANAGED_RESOURCE: 'delegation-managed-resource';
    readonly RESERVED_STREAM: 'delegation-reserved-stream';
    readonly UNKNOWN_USERNAME: 'delegation-unknown-username';
    readonly SELF_NOT_ALLOWED: 'delegation-self-not-allowed';
    readonly DELEGATE_MISMATCH: 'delegation-delegate-mismatch';
    readonly ALREADY_EXISTS: 'delegation-already-exists';
    readonly DELIVERY_FAILED: 'delegation-delivery-failed';
    readonly GENUINE_LOGIN_REQUIRED: 'delegation-genuine-login-required';
    /** Core 2.0.0-rc.98+: a delegate token called `getToken` / `acceptAttach` / `createAccount` (no delegation chains). */
    readonly CHAIN_NOT_ALLOWED: 'delegation-chain-not-allowed';
    readonly NOT_FOUND: 'delegation-not-found';
    readonly INVITE_EXPIRED: 'delegation-invite-expired';
    readonly NOT_ACTIVE: 'delegation-not-active';
    readonly USERNAME_TAKEN: 'delegation-username-taken';
    readonly INVALID_USERNAME: 'delegation-invalid-username';
    readonly UNKNOWN_CORE: 'delegation-unknown-core';
    readonly CREATION_FAILED: 'delegation-creation-failed';
    readonly PERSONAL_TOKEN_REQUIRED: 'delegation-personal-token-required';
    readonly MIRROR_NOT_STALE: 'delegation-mirror-not-stale';
    readonly GRANT_REQUIRES_OWNER: 'delegation-grant-requires-owner';
    readonly INVALID_KEEP_LIST: 'delegation-invalid-keep-list';
    /** Core 2.0.0-rc.99+: `requestAttach` past the pending-invite limit (429, `data.side` `'received'` or `'sent'`). */
    readonly TOO_MANY_PENDING_INVITES: 'delegation-too-many-pending-invites';
    /** Core 2.0.0-rc.99+: `createAccount` past the daily limit (429 + `Retry-After`, `data: { limit, retryAfterSeconds }`). */
    readonly TOO_MANY_ACCOUNTS_CREATED: 'delegation-too-many-accounts-created';
  };

  /** Typed delegation failure surfaced by {@link Delegation} methods. */
  export class DelegationError extends Error {
    constructor(message: string, id: DelegationErrorId | string, cause?: any, data?: any);
    readonly name: 'DelegationError';
    readonly id: DelegationErrorId | string;
    readonly cause?: any;
    readonly data?: any;
  }

  // --- Records ---

  export type DelegateIdentity = {
    username: string;
    /** Host with `.` replaced by `-`. */
    hostSlug: string;
  };

  /** How a relationship was made, set by the core (read-only). */
  export type DelegationOrigin = 'created' | 'attached';

  /** An entry of `listDelegates()` (B side). */
  export type DelegateRecord = {
    relId: string;
    delegate: DelegateIdentity;
    status: RelationshipStatus;
    requestedAt: number;
    activatedAt?: number | null;
    lastTokenIssuedAt?: number | null;
    /** How the relationship was made: `'created'` (the delegate created the account) or `'attached'` (the account invited an existing delegate). Absent from cores up to 2.0.0-rc.92. */
    origin?: DelegationOrigin;
  };

  /** An entry of `listControlled()` (A side). */
  export type ControlledRecord = {
    relId: string;
    controlled: DelegateIdentity;
    status: RelationshipStatus;
    requestedAt: number;
    activatedAt?: number | null;
    /** How the relationship was made: `'created'` (the delegate created the account) or `'attached'` (the account invited an existing delegate). Absent from cores up to 2.0.0-rc.92. */
    origin?: DelegationOrigin;
  };

  /**
   * The `delegation` record returned by `requestAttach` / `acceptAttach` /
   * `createAccount`. Shape varies by call: an invite carries `delegate` +
   * `expiresAt`; an activation carries `controlled` + `activatedAt`.
   */
  export type DelegationRecord = {
    relId: string;
    status: RelationshipStatus;
    delegate?: { username: string; hostSlug?: string };
    controlled?: { username: string; hostSlug?: string };
    requestedAt?: number;
    expiresAt?: number;
    activatedAt?: number;
  };

  export type TokenResult = {
    token: string;
    apiEndpoint: string;
  };

  export type CreateAccountParams = {
    username: string;
    email?: string;
    password?: string;
    core?: string;
    language?: string;
    /**
     * The invitation token, where the creating core's registration requires one (core 2.0.0-rc.99+; without a valid one
     * the core answers `400 invitationToken-invalid`, a plain API error). An older core ignores it.
     */
    invitationToken?: string;
    /**
     * The proof answered by `POST {register}email-challenge/verify` for `email`. Read only where the platform
     * requires a proved address at registration; not valid: `forbidden` (403) with `data.emailVerificationRequired: true`.
     */
    emailProof?: string;
  };

  /**
   * What became of the `email` given to `createAccount`: `'proved'` (the account's email, proved by `emailProof`),
   * `'asserted'` (the account's email, the platform asks no proof), `'pending'` (not the account's email until its
   * holder opens the verification link mailed to it).
   */
  export type CreatedAccountEmailStatus = 'proved' | 'asserted' | 'pending';

  export type CreateAccountResult = {
    delegation: DelegationRecord;
    apiEndpoint?: string;
    /** Absent when no `email` was given, or from a core of an earlier release. */
    emailStatus?: CreatedAccountEmailStatus;
    /** With `emailStatus: 'pending'`: whether the verification mail went out. */
    emailVerificationSent?: boolean;
  };

  export type DelegationOptions = {
    /** Explicit `pryv` module (needed by `openControlled` in browser bundles). */
    pryv?: any;
  };

  /**
   * Client for the `delegations.*` API family, bound to one personal
   * `pryv.Connection`.
   */
  export class Delegation {
    constructor(connection: any, opts?: DelegationOptions);
    static fromConnection(connection: any, opts?: DelegationOptions): Delegation;
    readonly connection: any;

    // B side (the controlled account)
    /** Core 2.0.0-rc.99+: past the pending-invite limit, 429 `delegation-too-many-pending-invites`. */
    requestAttach(delegateUsername: string): Promise<DelegationRecord>;
    cancelInvite(delegateUsername: string): Promise<void>;
    listDelegates(): Promise<DelegateRecord[]>;
    /**
     * `opts.keepAccessIds`: consent grants the delegate gave that the owner keeps (core 2.0.0-rc.31+), each by its
     * current id as `accesses.get` lists it (`<id>:<serial>` once updated, the bare id only when never updated);
     * an outdated one is refused (`delegation-invalid-keep-list`, `data.currentSerial`), nothing changed.
     */
    detachDelegate(delegateUsername: string, opts?: { keepAccessIds?: string[] }): Promise<void>;

    // A side (the delegate)
    /** Needs a sign-in of A: from core 2.0.0-rc.98 a delegate token gets 403 `delegation-chain-not-allowed`. */
    acceptAttach(controlledUsername: string): Promise<DelegationRecord>;
    /** Core 2.0.0-rc.99+: pending invites only; on an active or stale relationship, 404 `delegation-not-found`. */
    refuseAttach(controlledUsername: string): Promise<void>;
    listControlled(): Promise<ControlledRecord[]>;
    dismissControlled(controlledUsername: string): Promise<void>;
    /** Needs a sign-in of A: from core 2.0.0-rc.98 a delegate token gets 403 `delegation-chain-not-allowed`. */
    getToken(controlledUsername: string): Promise<TokenResult>;
    openControlled(controlledUsername: string): Promise<any>;
    /**
     * Needs a sign-in of A: from core 2.0.0-rc.98 a delegate token gets 403 `delegation-chain-not-allowed`.
     * Core 2.0.0-rc.99+: `params.invitationToken` where registration needs one; 429
     * `delegation-too-many-accounts-created` past the daily limit.
     */
    createAccount(params: CreateAccountParams): Promise<CreateAccountResult>;
  }
}
