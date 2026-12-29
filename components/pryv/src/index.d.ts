declare module 'pryv' {
  type Timestamp = number;
  type Identifier = string;

  /**
   * Common metadata returned by all API responses
   * @see https://api.pryv.com/reference/#in-method-results
   */
  export type ApiMeta = {
    /** API version in format {major}.{minor}.{revision} */
    apiVersion: string;
    /** Current server time as Unix timestamp in seconds */
    serverTime: Timestamp;
    /** Serial that changes when core or register is updated */
    serial: string;
  };
  export type PermissionLevel = 'read' | 'contribute' | 'manage' | 'create-only' | 'none';
  export type KeyValue = { [key: string]: string | number };

  export type Attachment = {
    id: Identifier;
    fileName: string;
    type: string;
    size: number;
    readToken: string;
  };

  export type Stream = {
    id: Identifier;
    name: string;
    parentId?: Identifier;
    clientData?: KeyValue;
    children: Stream[];
    trashed?: boolean;
    created: Timestamp;
    createdBy: Identifier;
    modified: Timestamp;
    modifiedBy: Identifier;
  };

  export type Event = {
    id: Identifier;
    streamIds: Identifier[];
    streamId: Identifier;
    time: Timestamp;
    duration?: Timestamp;
    type: string;
    content?: any;
    tags?: string[];
    description?: string;
    attachments?: Attachment[];
    clientData?: KeyValue;
    trashed?: boolean;
    created: Timestamp;
    createdBy: Identifier;
    modified: Timestamp;
    modifiedBy: Identifier;
  };

  export type Permission = {
    streamId: Identifier;
    level: PermissionLevel;
    feature?: 'selfRevoke' | 'secretSharing' | 'webhooks';
    setting?: 'forbidden' | 'allowed';
  };

  export type Access = {
    id: Identifier;
    token: string;
    type?: 'personal' | 'app' | 'shared';
    name: string;
    deviceName?: string;
    permissions: Permission[];
    lastUsed?: Timestamp;
    expireAfter?: number;
    expires?: Timestamp;
    deleted?: Timestamp;
    clientData?: KeyValue;
    created: Timestamp;
    createdBy: Identifier;
    modified: Timestamp;
    modifiedBy: Identifier;
    apiEndpoint: string;
  };

  /** An access as the server lists it without its credentials (`accessDeletions` of `accesses.get`). */
  export type AccessWithoutCredentials = Omit<Access, 'token' | 'apiEndpoint'>;

  type FollowedSlice = {
    id: Identifier;
    name: string;
    url: string;
    accessToken: string;
  };

  /** How an account email's ownership was established (`null`: stored before provenance was recorded). */
  export type AccountEmailVerificationMethod = 'email-link' | 'email-code' | 'operator' | 'registration' | 'legacy' | null;

  /** An entry of `AccountInformation.emails`. */
  export type AccountEmail = {
    value: string;
    primary: boolean;
    status: 'pending' | 'verified';
    /** When the address was proved, `null` when it was not. */
    verifiedAt: Timestamp | null;
    verificationMethod: AccountEmailVerificationMethod;
    /**
     * Pryv timestamp until which a new verification mail for the address is refused;
     * `null` when no cooldown runs. A refused resend's `retryAfterSeconds` stays authoritative.
     * Absent from cores up to 2.0.0-rc.92.
     */
    verificationCooldownUntil?: Timestamp | null;
  };

  export type AccountInformation = {
    username: string;
    email: string;
    language: string;
    storageUsed: {
      dbDocuments: number;
      attachedFiles: number;
    };
    /** The account's email addresses (cores with multiple emails per account). */
    emails?: AccountEmail[];
  };

  /** Trigger of an account auto-deletion schedule. */
  export type AutoDeletionMode = 'never' | 'date' | 'inactivity';
  /** What happens at the deadline: deletion, or transfer to a beneficiary (who becomes the account's controller). */
  export type AutoDeletionAction = 'delete' | 'transfer';

  /**
   * Transfer settings of `account.setAutoDeletion` (with `action: 'transfer'`).
   * Sending `name` or `dateOfBirth` replaces both (`''` and `''` remove them);
   * sending neither keeps them for the same beneficiary.
   */
  export type AutoDeletionTransferParams = {
    /** The beneficiary's address (not the account's own). */
    email: string;
    /** Only for the platform operator, to identify a beneficiary the email cannot reach; stored encrypted, never answered. */
    name?: string;
    /** `YYYY-MM-DD`, same use as `name`. */
    dateOfBirth?: string;
    /** `atSetup`: mailed now, with a decline link; `atTrigger`: only when the transfer starts. */
    notifyBeneficiary: 'atSetup' | 'atTrigger';
    /** Without a claim: `delete` (only where the holder may delete the account) or `keep`. */
    fallback: 'delete' | 'keep';
  };

  /** The transfer of a holder's setting, as answered (never the name or date of birth). */
  export type AutoDeletionTransferSetting = {
    email: string;
    notifyBeneficiary: 'atSetup' | 'atTrigger';
    fallback: 'delete' | 'keep';
    /** A name or a date of birth is stored. */
    identityGiven?: true;
  };

  /** The current or last transfer of an account (times in seconds). */
  export type AutoDeletionTransferState = {
    status: 'named' | 'open' | 'claimed' | 'completed' | 'declined' | 'cancelled' | 'lapsed' | 'fallback-delete';
    email: string;
    beneficiaryNotifiedAt?: Timestamp;
    openedAt?: Timestamp;
    /** End of the claim window. */
    endsAt?: Timestamp;
    claimedBy?: { username: string; at: Timestamp };
    /** Claims made with a wrong link (they refuse nothing). */
    failedClaims?: { count: number; lastAt: Timestamp };
    /** The holder was told the transfer started. */
    ownerNotifiedAt?: Timestamp;
    closedAt?: Timestamp;
    closedReason?: 'owner-activity' | 'delegate-activity' | 'owner-change' | 'declined';
  };

  /**
   * Parameters of `account.setAutoDeletion`.
   * @see https://pryv.github.io/reference/#methods-account-account-setAutoDeletion
   */
  export type AutoDeletionSetParams = {
    /** `default` removes the holder's setting: the platform's policy applies again. */
    mode: AutoDeletionMode | 'default';
    /**
     * With `mode: 'date'` (required then): an ISO-8601 instant with a time and
     * an offset or `Z`, e.g. `2027-06-01T23:59:59+02:00`. A date alone is refused.
     */
    date?: string;
    /** With `mode: 'inactivity'` (required then): whole days without use. */
    inactivityDays?: number;
    /** Default `delete`; the action must be in `features.autoDeletion.actions`. */
    action?: AutoDeletionAction;
    /** With `action: 'transfer'` (required then, refused otherwise). */
    transfer?: AutoDeletionTransferParams;
    /** Required to set a date or a period on an account that cannot receive reminders. */
    acknowledgeNoReminders?: true;
    /** The account password, required when the change arms a schedule, brings the deletion nearer, or sets or changes a transfer. */
    password?: string;
  };

  /** The holder's own auto-deletion setting (times in seconds). */
  export type AutoDeletionSetting = {
    mode: AutoDeletionMode;
    date?: Timestamp;
    inactivityDays?: number;
    action: AutoDeletionAction;
    transfer?: AutoDeletionTransferSetting;
    acknowledgedNoReminders?: boolean;
    updatedAt: Timestamp;
  };

  /**
   * The answer of `account.getAutoDeletion` and `account.setAutoDeletion`
   * (times in seconds).
   * @see https://pryv.github.io/reference/#methods-account-account-getAutoDeletion
   */
  export type AutoDeletion = {
    /** The policy in effect. */
    effective: {
      /** `user`: the holder's setting; `operator`: the platform's preset; `none`: not scheduled. */
      source: 'user' | 'operator' | 'none';
      mode: AutoDeletionMode;
      date?: Timestamp;
      inactivityDays?: number;
      action: AutoDeletionAction;
    };
    /** `null` when the account follows the platform's policy. */
    setting: AutoDeletionSetting | null;
    /** Latest use of the account (personal and app accesses, a delegate's included). */
    lastActivity: {
      personal: Timestamp | null;
      app: Timestamp | null;
      delegate: Timestamp | null;
      /** The latest of all; never moves backwards. */
      max: Timestamp | null;
      by: 'owner' | 'delegate' | null;
    };
    /** The deletion date the policy sets (the reminders count down to it). */
    deadline: Timestamp | null;
    /** When the account is actually due: the deadline, or later for the minimum notice. */
    deleteAt: Timestamp | null;
    deadlineReason: 'date' | 'inactivity' | 'minimum-notice' | null;
    nextReminderAt: Timestamp | null;
    remindersSent: Array<{ leadDays: number; at: Timestamp }>;
    /** Set when the schedule is held (`reason`: `no-email`, or the check that refused the deletion). */
    blocked: { reason: string; at: Timestamp } | null;
    mail: 'available' | 'no-email' | 'not-configured';
    bounds: { minDays: number; maxDays: number; minLeadDays: number };
    userOverride: boolean;
    allowUserOptOut: boolean;
    /** Actions the holder may choose; may be empty. */
    actions: AutoDeletionAction[];
    /** The current or last transfer, `null` when none. */
    transfer: AutoDeletionTransferState | null;
    /** Days a beneficiary has to claim the account once a transfer starts. */
    claimWindowDays: number;
  };

  /** `features.autoDeletion` of service info: absent when the platform turned the feature off. */
  export type AutoDeletionFeature = {
    triggers: Array<'date' | 'inactivity'>;
    actions: AutoDeletionAction[];
    /** Days before the deletion the reminders are sent, e.g. `[60, 30, 7, 1]`. */
    reminderLeadDays: number[];
    bounds: { minDays: number; maxDays: number; minLeadDays: number };
    userOverride: boolean;
    allowUserOptOut: boolean;
    mailAvailable: boolean;
  };

  /**
   * What a group member's chat reply discloses to the patient (`content.sentBy`
   * of the copy the patient receives): `member` (the default) the member's
   * `{ username, host }`, `pseudonym` a stable pseudonym of the member within
   * the group (`{ pseudonym }`), `none` nothing.
   */
  export type MemberAttribution = 'member' | 'pseudonym' | 'none';

  /**
   * The answer of `account.getGroupSettings` and `account.setGroupSettings`
   * (open-pryv.io 2.0.0-rc.99; personal token of the owner or of
   * a delegate administrator).
   * @see https://pryv.github.io/reference/#methods-account-account-getGroupSettings
   */
  export type GroupSettings = {
    memberAttribution: MemberAttribution;
  };

  export type HFSeries = {
    format: 'flatJSON';
    fields: string[];
    points: Array<Array<number | string>>;
  };

  /**
   * Response from adding data points to an HF series event
   * @see https://api.pryv.com/reference/#add-hf-series-data-points
   */
  export type HFSeriesAddResult = {
    status: 'ok';
    meta: ApiMeta;
  };

  type Run = {
    status: number;
    timestamp: Timestamp;
  };

  export type WebHookScopeKind = 'events' | 'streams' | 'accesses';

  /**
   * A named scope of a webhook: the webhook is notified only of changes matching
   * one of its scopes, and the call's `messages` carry the matched scope keys.
   * `kind` defaults to `events`. An `accesses` scope needs a personal access and
   * at least one of `streams`, `types`, `accessIds`.
   */
  export type WebHookScope =
    | {
      kind?: 'events';
      query?: Partial<Pick<EventQueryParamsStreamQuery, 'streams' | 'types' | 'content' | 'clientData' | 'state'>>;
    }
    | {
      kind: 'streams';
      query?: Partial<Pick<EventQueryParamsStreamQuery, 'streams' | 'state'>>;
    }
    | {
      kind: 'accesses';
      query?: Partial<Pick<EventQueryParamsStreamQuery, 'streams' | 'types' | 'state'>> & {
        accessIds?: Identifier[];
      };
    };

  /** Named scopes of a webhook, keyed by a name you choose. */
  export type WebHookScopes = { [key: string]: WebHookScope };

  export type WebHook = {
    id: Identifier;
    accessId: Identifier;
    url: string;
    minIntervalMs: number;
    maxRetries: number;
    currentRetries: number;
    state: 'active' | 'inactive';
    /** Present on a scoped webhook only. */
    scopes?: WebHookScopes;
    /**
     * Read-only. `true` when the webhook has a signing secret, so its calls carry
     * a `Pryv-Signature` header. Absent from cores that do not sign webhook calls.
     */
    signed?: boolean;
    runCount: number;
    failCount: number;
    lastRun: Run;
    runs: Run[];
    created: Timestamp;
    createdBy: Identifier;
    modified: Timestamp;
    modifiedBy: Identifier;
  };

  /**
   * A webhook as returned by `webhooks.create` and `webhooks.rotateSecret`: with its
   * signing secret (`whsec_...`), returned only by these two methods.
   */
  export type WebHookWithSecret = WebHook & {
    /** Absent from cores that do not sign webhook calls. */
    secret?: string;
  };

  /** A deleted item: in `eventDeletions`, `streamDeletions` and the answers of the `*.delete` methods. */
  export type ItemDeletion = {
    id: Identifier;
    deleted?: Timestamp;
    /** On an event deletion that keeps the event's integrity (`events.get` with `includeDeletions`). */
    integrity?: string;
  };

  /** An event changed by a `streams.delete` that deleted the stream for good. */
  export type StreamDeletionUpdatedEvent = {
    id: Identifier;
    /**
     * `mergedToParent` (with `mergeEventsWithParent: true`), `deleted` (the event was in
     * no other stream) or `updatedStreamIds` (the deleted streams were removed from it).
     */
    action: 'mergedToParent' | 'deleted' | 'updatedStreamIds';
  };

  export type Error = {
    id: string;
    message: string;
    data?: any;
    subErrors?: Error[];
  };

  /**
   * Custom error class for Pryv library errors.
   *
   * - `innerObject`: legacy field, set by the 2-arg constructor.
   * - `id` / `status` / `response`: structured fields populated by
   *   `PryvError.fromApiResponse(response, body)` for errors that came
   *   from a Pryv API call. All three are `undefined` for legacy errors.
   */
  export class PryvError extends globalThis.Error {
    constructor(message: string, innerObject?: globalThis.Error | object);
    /** `'PryvError'`, or the subclass name (`'MfaRequiredError'`, ...). */
    name: string;
    innerObject?: globalThis.Error | object;
    id?: string;
    status?: number;
    response?: { body: any; status: number };
    static fromApiResponse(response: Response, body?: any): PryvError;
  }

  /**
   * Timeout and cancellation of a request. `signal`: aborting it cancels the
   * request, which rejects with the signal's reason. `timeoutMs`: cut the
   * request (response headers and body) after this many milliseconds, which
   * rejects with a `TimeoutError`; 0: no timeout; null or absent: the
   * default (the connection's or service's `timeoutMs`, else none).
   */
  export type RequestOptions = {
    signal?: AbortSignal | AbortSignal[] | null;
    timeoutMs?: number | null;
  };

  /** Rejection of a request that exceeded its `timeoutMs`. */
  export class TimeoutError extends globalThis.Error {
    constructor(what: string, timeoutMs: number);
    name: 'TimeoutError';
    timeoutMs: number;
  }

  /**
   * Thrown by `Service.login` when the platform returned `{ mfaToken }`
   * instead of `{ token }`. Carries the `mfaToken` so the consumer can
   * call `Service.mfaVerify(userId, err.mfaToken, code)` after prompting
   * the user for their code. `method` (when present) says which factor to
   * prompt for: `'totp'` (authenticator app) or `'sms'`.
   */
  export class MfaRequiredError extends PryvError {
    constructor(mfaToken: string, response: Response, body?: any);
    name: 'MfaRequiredError';
    mfaToken: string;
    method?: 'totp' | 'sms' | string;
  }

  /** Catalogue of Pryv API error ids (mirrors open-pryv.io ErrorIds.js). */
  export const ERRORS: {
    readonly API_UNAVAILABLE: 'api-unavailable';
    readonly CORRUPTED_DATA: 'corrupted-data';
    readonly FORBIDDEN: 'forbidden';
    readonly INVALID_ACCESS_TOKEN: 'invalid-access-token';
    readonly INVALID_CREDENTIALS: 'invalid-credentials';
    readonly UNSUPPORTED_OPERATION: 'unsupported-operation';
    readonly INVALID_EVENT_TYPE: 'invalid-event-type';
    readonly INVALID_ITEM_ID: 'invalid-item-id';
    readonly INVALID_METHOD: 'invalid-method';
    readonly INVALID_OPERATION: 'invalid-operation';
    readonly INVALID_PARAMETERS_FORMAT: 'invalid-parameters-format';
    readonly INVALID_REQUEST_STRUCTURE: 'invalid-request-structure';
    readonly ITEM_ALREADY_EXISTS: 'item-already-exists';
    readonly MISSING_HEADER: 'missing-header';
    readonly UNEXPECTED_ERROR: 'unexpected-error';
    readonly UNKNOWN_REFERENCED_RESOURCE: 'unknown-referenced-resource';
    readonly UNKNOWN_RESOURCE: 'unknown-resource';
    readonly UNSUPPORTED_CONTENT_TYPE: 'unsupported-content-type';
    readonly TOO_MANY_RESULTS: 'too-many-results';
    readonly GONE: 'removed-method';
    readonly UNAVAILABLE_METHOD: 'unavailable-method';
    readonly INVALID_INVITATION_TOKEN: 'invitationToken-invalid';
    readonly INVALID_USERNAME: 'username-invalid';
    readonly USERNAME_REQUIRED: 'username-required';
    readonly INVALID_EMAIL: 'email-invalid';
    readonly INVALID_LANGUAGE: 'language-invalid';
    readonly INVALID_APP_ID: 'appid-invalid';
    readonly INVALID_PASSWORD: 'password-invalid';
    readonly INVALID_REFERER: 'referer-invalid';
    readonly EMAIL_REQUIRED: 'email-required';
    readonly PASSWORD_REQUIRED: 'password-required';
    readonly MISSING_REQUIRED_FIELD: 'missing-required-field';
    readonly NEW_PASSWORD_FIELD_IS_REQUIRED: 'newPassword-required';
    readonly DENIED_STREAM_ACCESS: 'denied-stream-access';
    readonly TOO_HIGH_ACCESS_FOR_SYSTEM_STREAMS: 'too-high-access-for-account-stream';
    readonly FORBIDDEN_MULTIPLE_ACCOUNT_STREAMS: 'forbidden-multiple-account-streams-events';
    readonly FORBIDDEN_ACCOUNT_EVENT_MODIFICATION: 'forbidden-none-editable-account-streams';
    readonly FORBIDDEN_TO_CHANGE_ACCOUNT_STREAM_ID: 'forbidden-change-account-streams-id';
    readonly FORBIDDEN_TO_EDIT_NONEDITABLE_ACCOUNT_FIELDS: 'forbidden-to-edit-noneditable-account-fields';
    readonly UNKNOWN_USER: 'unknown-user';
    readonly UNKNOWN_EMAIL: 'unknown-email';
    readonly WRONG_CORE: 'wrong-core';
    readonly INVALID_POLL_VERIFIER: 'invalid-poll-verifier';
    readonly POLL_VERIFIER_REQUIRED: 'poll-verifier-required';
    readonly POLL_URL_MISMATCH: 'poll-url-mismatch';
    readonly POLL_CHALLENGE_REQUIRED: 'poll-challenge-required';
  };

  export type CreateUserOptions = {
    username: string;
    password: string;
    email: string;
    /** Hosting key (from `flatHostings()`) or the literal `'auto'` */
    hosting: string;
    appId: string;
    language?: string;
    invitationToken?: string;
    referer?: string;
  };

  export type HostingItem = {
    key: string;
    name: string;
    description: string;
    region: string;
    zone: string;
    availableCore: string;
    available: boolean;
  };

  export type StreamsQuery = {
    any?: Identifier[];
    all?: Identifier[];
    not?: Identifier[];
  };

  /**
   * Condition on a JSON path of events' `content` or `clientData`.
   * `path` is a dot-path (segments: [a-zA-Z0-9_:-]) or `$` for the root
   * value; exactly one operator per condition. Conditions AND together.
   * Server support is advertised by `features.contentQueries` (see
   * `Service.supportsContentQueries()`).
   */
  export type ContentQueryCondition = { path: string } & (
    | { eq: string | number | boolean }
    | { neq: string | number | boolean }
    | { in: Array<string | number | boolean> }
    | { exists: boolean }
    | { gt: number } | { gte: number } | { lt: number } | { lte: number }
    | { prefix: string }
  );

  /** `events.get` parameters: all optional, as for the API. */
  export type EventQueryParams = {
    fromTime?: Timestamp;
    toTime?: Timestamp;
    streams?: string[];
    types?: string[];
    running?: boolean;
    sortAscending?: boolean;
    skip?: number;
    limit?: number;
    state?: 'default' | 'trashed' | 'all';
    modifiedSince?: Timestamp;
    includeDeletions?: boolean;
    content?: ContentQueryCondition[];
    clientData?: ContentQueryCondition[];
  };

  export type EventQueryParamsStreamQuery = Omit<EventQueryParams, 'streams'> & {
    streams?: string[] | StreamsQuery;
  };

  export type EditMetadata = 'created' | 'createdBy' | 'modified' | 'modifiedBy';

  export type APICallMethods = {
    // mfa
    'mfa.challenge': {
      params: null;
      res: {
        message: string;
      };
    };
    'mfa.recover': {
      params: {
        recoveryCode: string;
        username: string;
        password: string;
        appId: string;
      };
      res: {
        message: string;
      };
    };

    // events
    'events.get': {
      params: Partial<EventQueryParamsStreamQuery>;
      res: {
        eventDeletions?: ItemDeletion[];
        events: Event[];
      };
    };
    'events.getOne': {
      params: {
        id: Identifier;
        includeHistory?: boolean;
      };
      res: {
        event: Event;
        history?: Event[];
      };
    };
    'events.create': {
      params: Partial<Omit<Event, 'attachments' | EditMetadata>>;
      res: {
        event: Event;
      };
    };
    'events.update': {
      params: {
        id: Identifier;
        update: Partial<Omit<Event, 'id' | 'attachments' | EditMetadata>>;
      };
      res: {
        event: Event;
      };
    };
    'events.deleteAttachment': {
      params: {
        id: Identifier;
        fileId: Identifier;
      };
      res: {
        event: Event;
      };
    };
    /**
     * The first call trashes the event and answers it (`event`, with `trashed: true`);
     * a call on a trashed event deletes it for good and answers `eventDeletion`.
     */
    'events.delete': {
      params: {
        id: Identifier;
      };
      res: { event: Event } | { eventDeletion: ItemDeletion };
    };

    // HFS
    /** @deprecated Open Pryv.io v1 servers only: v2 servers have no `hfs.*` methods. */
    'hfs.create': {
      params: Partial<Omit<Event, 'attachments' | EditMetadata>>;
      res: {
        event: Event;
      };
    };
    /** @deprecated Open Pryv.io v1 servers only: v2 servers have no `hfs.*` methods. */
    'hfs.update': {
      params: {
        id: Identifier;
        update: Partial<Omit<Event, 'id' | 'attachments' | EditMetadata>>;
      };
      res: {
        event: Event;
      };
    };
    /** @deprecated Open Pryv.io v1 servers only: v2 servers have no `hfs.*` methods. */
    'hfs.delete': {
      params: {
        id: Identifier;
      };
      res: {
        event: Event;
      };
    };

    // Streams
    'streams.get': {
      params: {
        parentId?: Identifier;
        state?: 'default' | 'all';
        includeDeletionsSince?: Timestamp;
      };
      res: {
        streams: Stream[];
        streamDeletions?: ItemDeletion[];
      };
    };
    'streams.create': {
      params: Partial<Omit<Stream, 'children' | EditMetadata>>;
      res: {
        stream: Stream;
      };
    };
    'streams.update': {
      params: {
        id: Identifier;
        update: Partial<Stream>;
      };
      res: {
        stream: Stream;
      };
    };
    /**
     * The first call trashes the stream and answers it (`stream`, with `trashed: true`);
     * a call on a trashed stream deletes it and its descendants for good and answers
     * `streamDeletion`, with the events it changed in `updatedEvents`.
     */
    'streams.delete': {
      params: {
        id: Identifier;
        /**
         * What becomes of the events of a stream deleted for good: moved to the parent
         * stream (`true`) or deleted (`false`). Required by that second call when the
         * stream or a descendant has events.
         */
        mergeEventsWithParent?: boolean;
      };
      res:
        | { stream: Stream }
        | { streamDeletion: ItemDeletion; updatedEvents?: StreamDeletionUpdatedEvent[] };
    };

    // Accesses
    'accesses.get': {
      params: {
        includeExpired?: boolean;
        includeDeletions?: boolean;
      };
      res: {
        accesses: Access[];
        accessDeletions?: AccessWithoutCredentials[];
      };
    };
    'accesses.create': {
      params: Partial<
        Omit<Access, 'id' | 'lastUsed' | 'expires' | 'deleted' | EditMetadata>
      >;
      res: {
        access: Access;
      };
    };
    'accesses.delete': {
      params: {
        id: Identifier;
      };
      res: {
        accessDeletion: ItemDeletion;
        relatedDeletions?: ItemDeletion[];
      };
    };
    'accesses.checkApp': {
      params: {
        requestingAppId: string;
        deviceName?: string;
        requestedPermissions: Array<Permission & { defaultName: string }>;
      };
      res: {
        checkedPermissions?: Permission[];
        mismatchingAccess?: Access;
        matchingAccess?: Access;
      };
    };
    getAccessInfo: {
      params: null;
      res: {
        calls: KeyValue;
        user: KeyValue;
      };
    };

    // Webhooks
    'webhooks.get': {
      params: null;
      res: {
        webhooks: WebHook[];
      };
    };
    'webhooks.getOne': {
      params: {
        id: Identifier;
      };
      res: {
        webhook: WebHook;
      };
    };
    'webhooks.create': {
      params: {
        /** At most 2048 characters, `https` or `http`, without credentials. */
        url: string;
        scopes?: WebHookScopes;
      };
      res: {
        webhook: WebHookWithSecret;
      };
    };
    'webhooks.update': {
      params: {
        id: Identifier;
        /** `scopes` replaces the whole map. */
        update: Partial<Pick<WebHook, 'state' | 'scopes'>>;
      };
      res: {
        webhook: WebHook;
      };
    };
    'webhooks.delete': {
      params: {
        id: Identifier;
      };
      res: {
        webhookDeletion: ItemDeletion;
      };
    };
    'webhooks.test': {
      params: {
        id: Identifier;
      };
      res: {
        webhook: WebHook;
      };
    };
    'webhooks.rotateSecret': {
      params: {
        id: Identifier;
      };
      res: {
        webhook: WebHookWithSecret;
      };
    };

    // Followed Slices (Open Pryv.io v1 servers only)
    /** @deprecated Open Pryv.io v1 servers only: v2 servers have no `followedSlices.*` methods. */
    'followedSlices.get': {
      params: null;
      res: {
        followedSlices: FollowedSlice[];
      };
    };
    /** @deprecated Open Pryv.io v1 servers only: v2 servers have no `followedSlices.*` methods. */
    'followedSlices.create': {
      params: Partial<Pick<FollowedSlice, 'name' | 'url' | 'accessToken'>>;
      res: {
        followedSlice: FollowedSlice;
      };
    };
    /** @deprecated Open Pryv.io v1 servers only: v2 servers have no `followedSlices.*` methods. */
    'followedSlices.update': {
      params: {
        id: Identifier;
        update: Partial<Pick<FollowedSlice, 'name' | 'url' | 'accessToken'>>;
      };
      res: {
        followedSlice: FollowedSlice;
      };
    };
    /** @deprecated Open Pryv.io v1 servers only: v2 servers have no `followedSlices.*` methods. */
    'followedSlices.delete': {
      params: {
        id: Identifier;
      };
      res: {
        followedSliceDeletion: ItemDeletion;
      };
    };

    // Profile sets
    'profile.getApp': {
      params: null;
      res: {
        profile: KeyValue;
      };
    };
    'profile.updateApp': {
      params: {
        update: KeyValue;
      };
      res: {
        profile: KeyValue;
      };
    };
    'profile.getPublic': {
      params: null;
      res: {
        profile: KeyValue;
      };
    };
    'profile.updatePublic': {
      params: {
        update: KeyValue;
      };
      res: {
        profile: KeyValue;
      };
    };
    'profile.getPrivate': {
      params: null;
      res: {
        profile: KeyValue;
      };
    };
    'profile.updatePrivate': {
      params: {
        update: KeyValue;
      };
      res: {
        profile: KeyValue;
      };
    };

    // Account management
    'account.get': {
      params: null;
      res: {
        account: AccountInformation;
      };
    };
    'account.update': {
      params: {
        update: Partial<Omit<AccountInformation, 'username'>>;
      };
      res: {
        account: AccountInformation;
      };
    };
    'account.changePassword': {
      params: {
        oldPassword: string;
        newPassword: string;
      };
      res: null;
    };
    'account.getAutoDeletion': {
      /** No parameters: pass `{}`. */
      params: Record<string, never>;
      res: {
        autoDeletion: AutoDeletion;
      };
    };
    'account.setAutoDeletion': {
      params: AutoDeletionSetParams;
      res: {
        autoDeletion: AutoDeletion;
      };
    };
    'account.getGroupSettings': {
      /** No parameters: pass `{}`. */
      params: Record<string, never>;
      res: {
        groupSettings: GroupSettings;
      };
    };
    'account.setGroupSettings': {
      params: {
        memberAttribution: MemberAttribution;
      };
      res: {
        groupSettings: GroupSettings;
      };
    };
    'account.transferClaim': {
      /** Public: the token of the mailed claim link is the credential; `claimant` is the account taking over. */
      params: {
        appId: string;
        token: string;
        claimant: string;
      };
      res: {
        transfer: { status: 'invited' | 'completed'; username: string };
      };
    };
    'account.transferDecline': {
      /** Public: the token of the mailed decline link is the credential. */
      params: {
        appId: string;
        token: string;
      };
      res: {
        declined: true;
      };
    };
    'account.requestPasswordReset': {
      params: {
        appId: string;
      };
      res: null;
    };
    'account.resetPassword': {
      params: {
        resetToken: string;
        newPassword: string;
        appId: string;
      };
      res: null;
    };
  };

  type UnionToIntersection<U> = (
    U extends any ? (k: U) => any : never
  ) extends (k: infer I) => any
    ? I
    : never;
  type APICallResultUnion = APICallMethods[keyof APICallMethods]['res'];
  type APICallResultTypes = UnionToIntersection<
    NonNullable<APICallResultUnion>
  >;

  type PossibleError = {
    error?: Error;
  };

  type APICallResult<K extends keyof APICallMethods> =
    APICallMethods[K]['res'] & PossibleError;

  /** A key of any shape of a result (`events.delete` answers `event` or `eventDeletion`). */
  type APICallResultKey<R> = R extends unknown ? keyof R : never;
  /** The value under `K` in the result shapes that have it (`apiOne` throws when the key is missing). */
  type APICallResultValue<R, K extends PropertyKey> =
    R extends unknown ? (K extends keyof R ? R[K] : never) : never;

  export type APICallResultHandler<K extends keyof APICallMethods> = (
    result: APICallResult<K>, apicall: APICall<K>
  ) => Promise<any>;
  /** May be async: `getEventsStreamed` waits for the returned promises before resolving. */
  export type StreamedEventsHandler = (event: Event) => void | Promise<unknown>;

  export type StreamedEventsResult = {
    eventsCount?: number;
    eventDeletionsCount?: number;
    meta: ApiMeta;
  };

  export type EventFileCreationParams = Partial<
    Omit<Event, 'attachments' | EditMetadata>
  >;
  export type APICall<K extends keyof APICallMethods = keyof APICallMethods> =
    K extends keyof APICallMethods
      ? {
          method: K;
          params: APICallMethods[K]['params'];
          handleResult?: APICallResultHandler<K>;
        }
      : never;

  export type TypedAPICallResult = APICallResultTypes & PossibleError;

  export type APICallProgressHandler = (percentage: number) => void;

  export type AccessInfo =  Access & {
    calls: KeyValue;
    user: KeyValue;
    /**
     * Present when the access works through account delegation: a delegate
     * token or an access granted through it (`isDelegatedAccess`, with
     * `grantedVia: 'app'` for an app access granted by the delegate), or the
     * control access of a delegation (`kind: 'control'`).
     */
    delegation?: {
      isDelegatedAccess?: true;
      kind?: 'control';
      controlledUsername: string;
      delegate: { username: string; hostSlug?: string };
      grantedVia?: 'app';
    };
  }

  export type EventAPICallRes = {
    event?: Event;
  } & PossibleError;

  export class Connection {
    constructor (apiEndpoint: string, service?: Service);
    get service(): Service;
    /** From `accessInfo()`; rejects with the same `PryvError` on an error answer (e.g. `invalid-access-token`). */
    username(): Promise<string>;
    api<Calls extends APICall[] = APICall[]>(
      apiCalls: Calls,
      progress?: APICallProgressHandler,
      requestOptions?: RequestOptions,
    ): Promise<Array<TypedAPICallResult>>;
    apiOne<T extends keyof APICallMethods>(
      method: T,
      params: APICallMethods[T]['params'],
      expectedKey?: undefined,
      requestOptions?: RequestOptions,
    ): Promise<APICallMethods[T]['res']>;
    apiOne<T extends keyof APICallMethods, U extends APICallResultKey<APICallMethods[T]['res']>>(
      method: T,
      params: APICallMethods[T]['params'],
      expectedKey: U,
      requestOptions?: RequestOptions,
    ): Promise<APICallResultValue<APICallMethods[T]['res'], U>>;
    getEventsStreamed(
      queryParams: Partial<EventQueryParamsStreamQuery>,
      forEachEvent: StreamedEventsHandler,
      requestOptions?: RequestOptions,
    ): Promise<StreamedEventsResult>;
    /**
     * Latest event per value for a content path (form-prefill lookup).
     * Pages internally; requires server content-query support.
     */
    getLatestByContent(
      path: string,
      values: Array<string | number | boolean>,
      baseQuery?: Partial<EventQueryParamsStreamQuery>,
      requestOptions?: RequestOptions,
    ): Promise<Map<string | number | boolean, Event>>;
    createEventWithFile(
      params: EventFileCreationParams,
      filePath: string | Buffer | Blob,
      requestOptions?: RequestOptions,
    ): Promise<EventAPICallRes>;
    createEventWithFormData(
      params: EventFileCreationParams,
      formData: FormData,
      requestOptions?: RequestOptions,
    ): Promise<EventAPICallRes>;
    createEventWithFileFromBuffer(
      params: EventFileCreationParams,
      bufferData: string | Buffer | Blob,
      filename: string,
      requestOptions?: RequestOptions,
    ): Promise<EventAPICallRes>;
    addPointsToHFEvent(
      eventId: Identifier,
      fields: string[],
      points: Array<Array<number | string>>,
      requestOptions?: RequestOptions,
    ): Promise<HFSeriesAddResult>;
    /**
     * Memoized (successes only); pass `forceRefresh: true` to bypass + refresh the cache.
     * Rejects with a `PryvError` when the server answers with an error (e.g. `invalid-access-token`),
     * the server's error on `innerObject`, as `apiOne()` does.
     */
    accessInfo(forceRefresh?: boolean, requestOptions?: RequestOptions): Promise<AccessInfo>;
    /** Update an access by composite id. */
    updateAccess(id: string, changes: object): Promise<object>;
    /** Fetch an access including its full version history. */
    getAccessWithHistory(id: string): Promise<{ access: object, current?: string, history?: object[] }>;
    revoke(throwOnFail?: boolean, usingConnection?: Connection): Promise<any>;
    readonly deltaTime: number;
    readonly apiEndpoint: string;
    readonly token: string | null;
    readonly endpoint: string;
    /**
     * `chunkSize`: calls per HTTP request in `api()`. `timeoutMs` (0: none) and
     * `signal` (null: none) apply to every request of this connection; a
     * call's own `requestOptions.timeoutMs` replaces the timeout, both signals apply.
     */
    options: { chunkSize: number; timeoutMs: number; signal: AbortSignal | null };

    post(
      path: string,
      data: Object | any[],
      requestOptions?: RequestOptions,
    ): Promise<Object | Object[]>;
    get(path: string, queryParams?: Object, requestOptions?: RequestOptions): Promise<Object | Object[]>;

    /** @internal */
    _chunkedBatchCall(
      apiCalls: APICall[],
      progress?: APICallProgressHandler,
      httpHandler?: (batch: any[]) => Promise<any>
    ): Promise<any[]>;
  }

  /**
   * A {@link Connection} whose access token is DPoP-sender-constrained
   * (RFC 9449): every request carries a fresh proof signed with `keyPair`
   * and presents the token under the `DPoP` scheme. Built by
   * {@link OAuth2Client} with `dpop: true`, or directly from an apiEndpoint
   * whose token was bound to `keyPair`.
   */
  export class SignedConnection extends Connection {
    constructor (apiEndpoint: string, keyPair: CryptoKeyPair, service?: Service);
  }

  export type serviceCustomizations = {
    name?: string;
    assets?: {
      definitions?: string;
    };
  };

  export type ServiceInfo = {
    register: string;
    access: string;
    api: string;
    name: string;
    home: string;
    support: string;
    terms: string;
    eventTypes: string;
    version?: string;
    /** Root URL of the platform's account app, when the platform names one. */
    account?: string;
    assets?: {
      definitions: string;
    };
    serial?: string;
    features?: {
      noHF?: boolean;
      /** Account delegation is available on this platform. */
      delegation?: boolean;
      /** Account auto-deletion: what an account holder may schedule. */
      autoDeletion?: AutoDeletionFeature;
      /**
       * Access requests accept a poll challenge (`pollChallenge`); `required`:
       * the platform refuses a request without one. Absent on an older core.
       */
      accessRequestPollChallenge?: { methods: Array<'S256'>; required: boolean };
      [key: string]: any;
    };
  };

  /** Options of a poll of an access request ({@link Service.pollAccessRequest}, {@link Service.connectFromKey}). */
  export type AccessRequestPollOptions = {
    /**
     * The poll verifier of the request (`pollVerifier` of the
     * {@link Service.startAccessRequest} envelope), sent in the
     * `Pryv-Poll-Verifier` header. Default: the one this process kept for that
     * request, if any. Never combine it with a poll URL read from a return
     * address (a crafted link can point it at another host, which would then
     * receive the verifier): poll by the key, or by the `poll` URL kept from
     * {@link Service.startAccessRequest}.
     */
    pollVerifier?: string;
  };

  export type AssetsConfig = {
    baseUrl: string;
    href: string;
    favicon: {
      [key: string]: string;
      default: string;
    };
    css: {
      [key: string]: string;
      default: string;
    };
    'lib-js': {
      [key: string]: KeyValue | any;
    };

    [key: string]: any;
  };

  export class ServiceAssets {
    static setup(pryvServiceAssetsSourceUrl: string): Promise<ServiceAssets>;
    get(keyPath?: string): any;
    getUrl(keyPath?: string): string;
    relativeURL(url: string): string;
    setAllDefaults(): Promise<void>;
    setFavicon(): void;
    loadCSS(): Promise<void>;
    loginButtonLoadCSS(): Promise<void>;
    loginButtonGetHTML(): Promise<string>;
    loginButtonGetMessages(): Promise<KeyValue>;
  }

  export class Service {
    constructor (
      serviceInfoUrl: string,
      serviceCustomizations?: serviceCustomizations,
      options?: RequestOptions,
    );
    /** `timeoutMs` / `signal` for every HTTP request of this service; shared with the Connection that created it. */
    options: RequestOptions;
    info(forceFetch?: boolean): Promise<ServiceInfo>;
    setServiceInfo(serviceInfo: Partial<ServiceInfo>): void;
    assets(forceFetch?: boolean): Promise<ServiceAssets | null>;
    infoSync(): ServiceInfo | null;
    /** On a path-style multi-core platform, built on the account's home core (asked once from the register). */
    apiEndpointFor(username: string, token?: string): Promise<string>;
    /** Retries a `421` `wrong-core` answer once, on the core the register names as the account's. */
    login(
      username: string,
      password: string,
      appId: string,
      originHeader?: string,
    ): Promise<Connection>;

    supportsHF(): Promise<boolean>;
    /** Whether the platform supports events.get content/clientData query conditions. */
    supportsContentQueries(): Promise<boolean>;
    isDnsLess(): Promise<boolean>;

    userExists(userId: string): Promise<boolean>;
    userIdForEmail(email: string): Promise<string | null>;
    availableHostings(): Promise<any>;
    flatHostings(): Promise<HostingItem[]>;
    createUser(opts: CreateUserOptions): Promise<{ username: string; apiEndpoint: string }>;
    requestPasswordReset(userId: string, appId: string): Promise<void>;
    resetPassword(userId: string, newPassword: string, resetToken: string, appId: string): Promise<void>;
    mfaChallenge(userId: string, mfaToken: string): Promise<void>;
    mfaVerify(userId: string, mfaToken: string, code: string): Promise<Connection>;

    startAccessRequest(authRequest: AuthSettings['authRequest'], options?: {
      /**
       * `true`: create a poll proof (its challenge is sent with the request).
       * When the core stored it, the envelope carries `pollVerifier`, and the
       * accepted request is collected only with it. Default `false`.
       */
      pollProof?: boolean;
    }): Promise<{
      key: string;
      authUrl: string;
      poll: string;
      pollRateMs: number;
      /** Echoed only by a core that understood `authRequest.consent`. */
      consent?: AuthRequestConsentForm;
      /** Echoed only by a core that understood `authRequest.cmcInvites`. */
      cmcInvites?: AuthCmcInvite[];
      /**
       * Echoed (`true`) only by a core that understood
       * `authRequest.actAsManagedOnly`; absent otherwise.
       */
      actAsManagedOnly?: true;
      /**
       * Echoed in its stored form (texts trimmed, `logoUri` dropped when its
       * host is not allowed) only by a core that stored
       * `authRequest.requesterDisplay`; absent from an older core or when the
       * platform does not show declared names.
       */
      requesterDisplay?: AuthRequesterDisplay;
      /** Echoed only by a core that stored the poll challenge. */
      pollChallengeMethod?: 'S256';
      /**
       * With `options.pollProof`, when the core stored the challenge: the
       * verifier that collects the accepted request (keep it secret; pass it
       * as `options.pollVerifier` from another process).
       */
      pollVerifier?: string;
    }>;
    /**
     * Poll an access request once, by its full poll URL (recommended) or its
     * `key`. A key started in this process polls the poll URL the server issued
     * for it (the core holding the request); an unknown key polls
     * `access + key`, which may miss the request on a multi-core platform.
     * A request with a poll proof is collected only with its verifier
     * (`options.pollVerifier`, else the one kept in this process); without it,
     * an accepted request throws a {@link PryvError} `poll-verifier-required`.
     * For a request started in this process, the verifier is sent only to the
     * poll URL the server issued: another URL that carries its key throws
     * `poll-url-mismatch`. With an explicit `options.pollVerifier`, never pass
     * a poll URL read from a return address.
     */
    pollAccessRequest(keyOrPollUrl: string, options?: AccessRequestPollOptions): Promise<any>;
    /**
     * Resolve an auth-flow polling `key` (from {@link Service.startAccessRequest})
     * into a working {@link Connection}. Polls the access request once (as
     * {@link Service.pollAccessRequest} does with a key); throws a
     * {@link PryvError} unless the access is `ACCEPTED`.
     */
    connectFromKey(key: string, options?: AccessRequestPollOptions): Promise<Connection>;

    static buildAPIEndpoint(
      serviceInfo: ServiceInfo,
      username: string,
      token?: string,
    ): string;
  }

  /**
   * Module-level convenience over {@link Service#connectFromKey}: builds a
   * transient {@link Service} for `serviceInfoUrl`, fetches its info, and
   * resolves the auth-flow polling `key` into a working {@link Connection}.
   * Mirrors the `pryv.connectFromKey(key, serviceInfoUrl)` shape the headless
   * polling pattern documents.
   */
  export function connectFromKey(
    key: string,
    serviceInfoUrl: string,
    serviceCustomizations?: serviceCustomizations,
    options?: AccessRequestPollOptions,
  ): Promise<Connection>;

  export type AuthRequestedPermission = {
    streamId: Identifier;
    defaultName: string;
    level: PermissionLevel;
  };

  /**
   * How the consent screen should present each requested permission.
   *
   * The lists name permission ids: a stream permission's `streamId`, a
   * feature permission's `feature`. Together they give three words for
   * what an entry means to the user:
   *
   *   mandatory  listed in `mandatory` : required; cannot be unticked
   *   opt-out    in neither list       : optional, shown pre-selected
   *   opt-in     listed in `optIn`     : optional, shown NOT pre-selected
   *
   * An id may not appear in both lists, and every id must match exactly
   * one requested permission. A core that predates this ignores the whole
   * object, so the consent falls back to all-or-nothing instead of
   * failing; `AuthRequestConsentForm` echoed back is how you tell.
   */
  export type AuthRequestConsent = {
    /** Default false: the user may only accept the whole set or deny. */
    allowUserChoice?: boolean;
    mandatory?: string[];
    optIn?: string[];
  };

  /**
   * The resolved consent form: the requested permissions with their
   * annotations attached, as the auth page renders them. Returned by the
   * auth-request POST and carried on the NEED_SIGNIN poll, in both cases
   * ONLY when the request carried a `consent` object the core understood.
   */
  export type AuthRequestConsentForm = {
    allowUserChoice: boolean;
    permissions: Array<
      (
        | {
            streamId: Identifier;
            level: PermissionLevel;
            /** Echoed only when the request carried it. */
            defaultName?: string;
            /** Present when the core resolved the stream's real name. */
            name?: string;
          }
        | { feature: string; setting: string }
      ) & {
        mandatory?: true;
        optIn?: true;
      }
    >;
  };

  /**
   * A cross-account messaging invite the user is asked to answer in the same
   * authorisation request (`authRequest.cmcInvites`): the capability URL the
   * app received, whether declining it refuses the whole request, and for
   * which account it is accepted (`'target'`: the account the access is
   * granted for, when the user acts for an account it manages).
   */
  export type AuthRequestCmcInvite = {
    capabilityUrl: string;
    mandatory?: boolean;
    for?: 'self' | 'target';
    /**
     * Name of the data grant the user mints when accepting the invite (1 to
     * 256 characters); unset, the grant takes the platform's default name.
     * Requires a core that supports it: an older core refuses the whole
     * request with `400 invalid-parameters`. A name of the shapes the
     * server gives a relationship's accesses (`cmc-back-channel-...`,
     * `cmc:<x>:<y>@<z>`, `cmc-member:<x>:<y>@<z>`; `isReservedAccessName` of
     * `@pryv/cmc`) refuses the whole request with `400 invalid-operation`,
     * `data.id` `cmc-reserved-access-name` (the open-pryv.io release after
     * 2.0.0-rc.113).
     */
    accessName?: string;
  };

  /** A text, or texts by language code (`en`, `fr`, `de-CH`). */
  export type AuthLocalizedText = string | { [languageCode: string]: string };

  /**
   * How the auth page may name the requesting app when the platform's app
   * catalog does not know its `requestingAppId` (`authRequest.requesterDisplay`).
   * The page shows it as self-declared: with the app id and a "not verified"
   * note, never in place of a catalog entry, and not when it repeats the
   * catalog name of another app. Not kept on the created access.
   *
   * A malformed value (wrong shape, a text too long or with control
   * characters, a logo that is not https) is refused with
   * `400 invalid-parameters`. A core that predates it, or a platform that
   * does not show declared names, ignores it: no echo.
   */
  export type AuthRequesterDisplay = {
    /** 1 to 64 characters per text, no newline or control characters. */
    name: AuthLocalizedText;
    /**
     * https URL (at most 2048 characters, no user information, no fragment).
     * Shown only when its host is on the platform's `access:logoHosts` list;
     * otherwise dropped and missing from the echo.
     */
    logoUri?: string;
    /** One line, 1 to 140 characters per text, shown in a fixed, attributed frame. */
    purpose?: AuthLocalizedText;
  };

  /** An invite as the core echoes it back, with its defaults filled in. */
  export type AuthCmcInvite = {
    capabilityUrl: string;
    mandatory: boolean;
    for: 'self' | 'target';
    /** Present only when the invite was sent with an `accessName`. */
    accessName?: string;
  };

  /**
   * What the auth page did with one invite, in the ACCEPTED body (one per
   * invite, in order). A hint: the requester learns the truth from its inbox.
   */
  export type AuthCmcInviteOutcome =
    | { acceptEventId: string; dataGrantAccessId?: string; acceptedFor?: 'self' }
    | { declined: true }
    | { reason: string };

  export type States =
    | 'ERROR'
    | 'LOADING'
    | 'INITIALIZED'
    | 'NEED_SIGNIN'
    | 'ACCEPTED'
    | 'SIGNOUT'
    | 'REFUSED'
    | 'SWITCHING';

  /**
   * An account remembered by the sign-in button. `actingAs` marks an account
   * used through account delegation (`delegate`: the person acting).
   */
  export type AuthProfile = {
    username: string;
    actingAs?: { username: string; delegate: string };
  };

  export type StateChangeTypes = {
    ERROR: {
      message?: string;
      error?: Error | unknown;
    };
    LOADING: {};
    INITIALIZED: {
      serviceInfo: ServiceInfo;
      /**
       * Present when a stored sign-in was not used on page load:
       * `'MISSING_PERMISSIONS'` (its access does not cover the requested
       * permissions; a click on the button asks for them again) or
       * `'STORED_ACCESS_REFUSED'` (its token was refused).
       */
      reasonId?: 'MISSING_PERMISSIONS' | 'STORED_ACCESS_REFUSED';
      /** With `reasonId: 'MISSING_PERMISSIONS'`: the requested permissions the stored access does not cover. */
      missingPermissions?: AuthRequestedPermission[];
    };
    NEED_SIGNIN: {
      authUrl: string;
      clientData?: KeyValue;
      code?: number;
      key: string;
      lang: string;
      oauthState?: string;
      poll: string;
      poll_rate_ms: number;
      requestedPermissions: Array<{
        streamId: string;
        level: PermissionLevel;
        defaultName: string;
      }>;
      consent?: AuthRequestConsentForm;
      /** Present only when the request carried `cmcInvites` the core understood. */
      cmcInvites?: AuthCmcInvite[];
      /** Present only when the request carried `actAsManagedOnly: true` and the core understood it. */
      actAsManagedOnly?: true;
      /** Present only when the request carried `requesterDisplay` and the core stored it (stored form). */
      requesterDisplay?: AuthRequesterDisplay;
      /** Present only when the core stored the request's poll challenge. */
      pollChallengeMethod?: 'S256';
      requestingAppId: string;
      returnURL?: string | null;
      serviceInfo?: ServiceInfo;
    };
    ACCEPTED: {
      serviceInfo?: ServiceInfo;
      /**
       * Present only when the account comes from stored credentials or from
       * the return of a sign-in by redirection (the states without `key`).
       * The state an `onStateChange` listener receives after a popup sign-in
       * carries `key` instead: use `connectFromKey(key, serviceInfoUrl)`.
       */
      apiEndpoint?: string;
      /** Present only when `apiEndpoint` is (see above). */
      username?: string;
      /** Present on inline delivery; absent when a one-time `handoff` key is used. */
      token?: string;
      /**
       * Key of the auth request that just completed (use it with
       * `connectFromKey`). Absent when the account comes from stored
       * credentials: page load, an account switch without sign-in, or the
       * return to the previous account after a switch that did not complete.
       * Also absent on the return from a sign-in by redirection (`returnURL`,
       * including `'auto#'` on a phone or tablet): that state carries
       * `apiEndpoint` with its token instead. Handle both:
       * `state.key ? connectFromKey(state.key) : new Connection(state.apiEndpoint)`.
       */
      key?: string;
      /** Display hint posted by the auth page for a grant on a controlled account; `accessInfo().delegation` is authoritative. */
      delegation?: {
        isDelegatedAccess: true;
        controlledUsername: string;
        delegate: { username: string; hostSlug?: string };
      };
      profile?: AuthProfile;
      /**
       * Requested permissions the access does not cover, on a sign-in from
       * stored credentials or an account switch without sign-in, when asking
       * again would not help (an access through account delegation, or a
       * stored sign-in already made for this request). Absent when covered.
       */
      missingPermissions?: AuthRequestedPermission[];
      /** One-time credential hand-off key (shared-secret delivery), in place of `token`. */
      handoff?: { type: 'shared-secret'; key: string };
      /** What the auth page did with each invite of the request (a hint). */
      cmcInvites?: AuthCmcInviteOutcome[];
    };
    SIGNOUT: {};
    SWITCHING: {
      from: string | null;
      /** null: the account is chosen in the sign-in popup */
      to: string | null;
    };
    /**
     * The auth request was refused on the auth page; followed by
     * INITIALIZED (the sign-in button resets).
     */
    REFUSED: {
      /**
       * Why, as set by the auth page, e.g. `'REFUSED_BY_USER'`,
       * `'REFUSED_MANDATORY_CONSENT'` or `'MANDATORY_CONSENT_FAILED'`.
       */
      reasonId?: string;
      message?: string;
      serviceInfo?: ServiceInfo;
    };
  };

  export type StateChange<K extends States> = StateChangeTypes[K] & {
    id: K;
    status: K;
  };

  /**
   * Response from auth-request POST endpoint
   * @see https://pryv.github.io/reference/#auth-request
   */
  export type AuthRequestResponse = {
    status: 'NEED_SIGNIN';
    authUrl: string;
    /** @deprecated Use authUrl instead */
    url?: string;
    key: string;
    poll: string;
    poll_rate_ms: number;
    requestingAppId: string;
    requestedPermissions: AuthRequestedPermission[];
    consent?: AuthRequestConsentForm;
    cmcInvites?: AuthCmcInvite[];
    actAsManagedOnly?: true;
    requesterDisplay?: AuthRequesterDisplay;
    lang?: string;
    returnURL?: string;
    clientData?: KeyValue;
    serviceInfo?: ServiceInfo;
  };

  /**
   * Account menu entries of the sign-in button. `false` on an entry, or its
   * name in `hide`, hides it.
   */
  export type LoginButtonMenuSettings = {
    logout?: boolean;
    account?: boolean;
    info?: boolean;
    /** Account switcher (remembered accounts, "Another account...", "Switch back"). */
    switch?: boolean;
    hide?: Array<'logout' | 'account' | 'info' | 'switch'>;
  };

  export type AuthSettings = {
    spanButtonID?: string;
    onStateChange?: (state: StateChange<States>) => void;
    /**
     * Account menu shown when the signed-in button is clicked (default: on).
     * `false` restores the plain logout confirmation.
     */
    menu?: LoginButtonMenuSettings | false;
    /** Root URL of the account app; overrides the service's `account`. */
    accountUrl?: string;
    /** Most accounts remembered for this app (default 5); the least recently used is forgotten first. */
    maxProfiles?: number;
    /**
     * Path of the cookies that keep the sign-in (default `'/'`, the whole
     * site). Two deployments with the same app id on one host stay apart
     * only when each has its own sub-path (`'/prod/'`, `'/staging/'`): a
     * cookie for `/` is sent to every path.
     */
    cookiePath?: string;
    authRequest: {
      requestingAppId: string;
      languageCode?: string;
      requestedPermissions: AuthRequestedPermission[];
      consent?: AuthRequestConsent;
      /**
       * Cross-account messaging invites the user answers in the same
       * sign-in (1 to 8). The ACCEPTED state carries one outcome per invite;
       * a declined mandatory invite ends the request REFUSED with
       * `reasonId: 'REFUSED_MANDATORY_CONSENT'`. An older core ignores the field.
       */
      cmcInvites?: AuthRequestCmcInvite[];
      /**
       * Where the sign-in happens: `'auto#'` (default, also when unset or
       * `false`) opens a popup on desktop and redirects on a phone or tablet;
       * `'self#'` always redirects and comes back to the current page; a URL
       * always redirects and comes back to that URL. Must end with `#`, `?`
       * or `&`.
       */
      returnURL?: string | false;
      /**
       * Your own auth page for this request (query parameters allowed, e.g. a
       * `username` hint or `backUrl` / `backLabel`). The platform honours it
       * only when it matches one of its `access:trustedAuthUrls` entries and
       * refuses the request otherwise; unset, the platform's default auth page
       * is used.
       */
      authUrl?: string;
      referer?: string;
      clientData?: KeyValue;
      deviceName?: string;
      expireAfter?: number;
      /**
       * Credential delivery mode. Defaults to `'shared-secret'`: the token is
       * delivered through a one-time secret instead of the ACCEPTED poll, and
       * `connectFromKey` redeems it. `'inline'` opts out (no field sent, legacy
       * inline delivery). An older core ignores the field and delivers inline.
       */
      credentialHandoff?: 'shared-secret' | 'inline';
      /**
       * Poll proof of the sign-in button and `AuthController` (a setting of
       * this library, never sent): `'S256'` (default) sends the SHA-256 of a
       * random verifier kept in the page, and the core then delivers the
       * granted access only to a poll that shows the verifier, not to whoever
       * holds the request key. `'none'` opts out. An older core ignores the
       * challenge and the flow is unchanged. Ignored by
       * `Service.startAccessRequest` (opt in there with `options.pollProof`).
       */
      pollProof?: 'S256' | 'none';
      /**
       * Your own poll challenge (base64url SHA-256 of a verifier you keep),
       * for `Service.startAccessRequest` only; prefer its `options.pollProof`.
       * The sign-in button and `AuthController` never send it (they cannot
       * receive your verifier): they send the challenge of their own proof.
       */
      pollChallenge?: string;
      /**
       * Method of `pollChallenge`: only `'S256'` (the default). For
       * `Service.startAccessRequest` only, like `pollChallenge`.
       */
      pollChallengeMethod?: 'S256';
      serviceInfo?: Partial<ServiceInfo>;
      /**
       * Whether the sign-in may grant the access for an account the user
       * controls through account delegation: 'allow' (server default),
       * 'deny', or the username to preselect.
       */
      actAs?: 'allow' | 'deny' | string;
      /**
       * `true`: the access must be granted for an account the user manages
       * through account delegation, never for the signed-in account itself.
       * Requires `actAs: 'allow'` or a username (a core refuses it with
       * `actAs: 'deny'` or without `actAs`). The sign-in button leaves it out
       * of any request it sends with `actAs: 'deny'` (a switch back to the
       * signed-in account sends it); `Service.startAccessRequest` sends it as given.
       * Enforced by the auth page, not the core. An older core drops the
       * field and does not echo it (see `Service.startAccessRequest`).
       */
      actAsManagedOnly?: boolean;
      /**
       * How the auth page may name your app when the platform's app catalog
       * does not know `requestingAppId` (shown as self-declared). Sent as
       * given; see {@link AuthRequesterDisplay}.
       */
      requesterDisplay?: AuthRequesterDisplay;
    };
  };

  export type LoginButtonConstructor = new (
    authSettings: AuthSettings,
    service: Service,
  ) => CustomLoginButton;

  export type SetupAuth = (
    settings: AuthSettings,
    serviceInfoUrl: string,
    serviceCustomizations?: serviceCustomizations,
    humanInteraction?: LoginButtonConstructor,
  ) => Promise<Service>;

  export type AuthStates = {
    ERROR: 'ERROR';
    LOADING: 'LOADING';
    INITIALIZED: 'INITIALIZED';
    NEED_SIGNIN: 'NEED_SIGNIN';
    AUTHORIZED: 'ACCEPTED';
    SIGNOUT: 'SIGNOUT';
    REFUSED: 'REFUSED';
    SWITCHING: 'SWITCHING';
  };

  type AuthStatePayload = {
    status: AuthStates[keyof AuthStates];
    message?: string;
    error?: Error | unknown;
  };

  /** A remembered account as stored (credentials included). */
  export type StoredAuthProfile = AuthProfile & {
    apiEndpoint: string;
    unavailable?: true;
    /** Fingerprint of the requested permissions of the sign-in that stored it. */
    permissionsFingerprint?: string;
  };

  /**
   * Stored sign-in data. The top-level `apiEndpoint` / `username` are the
   * active account (absent after logging out of one of several accounts);
   * `profiles` lists every remembered account, most recently used first.
   * The default button stores the two parts in two cookies.
   */
  export type StoredAuthorizationData = {
    apiEndpoint?: string;
    username?: string;
    actingAs?: AuthProfile['actingAs'];
    /** Fingerprint of the requested permissions of the active account's sign-in. */
    permissionsFingerprint?: string;
    /** Auth page of the sign-in (without query), kept to locate the account app. */
    authUrl?: string;
    /**
     * The platform the sign-in was made on (`AuthController.platform`); absent
     * when an earlier version stored it.
     */
    platform?: string;
    profiles?: StoredAuthProfile[];
  } | null;

  export type CustomLoginButton = {
    init?: () => Promise<Service>;
    /** What the button stored, synchronously. */
    getAuthorizationData(): StoredAuthorizationData;
    onStateChange(state: AuthStatePayload): Promise<void>;
    onClick(): void;
    /**
     * Store the data as given. A button that builds it itself adds
     * `platform: authController.platform`, so that it is not used under
     * another platform.
     */
    saveAuthorizationData?: (authData: StoredAuthorizationData) => void;
    deleteAuthorizationData?: () => Promise<void>;
    finishAuthProcessAfterRedirection?: (authController: AuthController) => Promise<void>;
    /**
     * `true` when the page is the return of a sign-in by redirection that
     * this button started: the stored sign-in is then not checked against
     * the requested permissions (the return replaces it).
     */
    hasAuthReturn?: () => boolean;
    /**
     * Called when the signed-in button is clicked. Return `false` to fall
     * back to the SIGNOUT state (logout confirmation); log out from the menu
     * with `AuthController.signOut()`.
     */
    showMenu?: () => boolean | void;
  };

  export class LoginButton implements CustomLoginButton {
    constructor(authSettings: AuthSettings, service: Service);
    auth: AuthController;
    authSettings: AuthSettings;
    service: Service;
    serviceInfo: ServiceInfo;
    languageCode: string;
    messages: KeyValue;
    text: string;
    popup?: Window | null;
    loginButtonSpan?: HTMLElement;
    loginButtonText?: HTMLElement;

    init(): Promise<Service>;
    onClick(): void;
    onStateChange(state: AuthStatePayload): Promise<void>;
    getAuthorizationData(): StoredAuthorizationData;
    saveAuthorizationData(authData: StoredAuthorizationData): void;
    deleteAuthorizationData(): Promise<void>;
    finishAuthProcessAfterRedirection(authController: AuthController): Promise<void>;
    hasAuthReturn(): boolean;
    showMenu(): boolean;
    /** Resolves when the re-initialization it may start (a dismissed "Log out?") is done. */
    closeMenu(): Promise<void>;
    /** The re-initialization started by the last menu action, if any. */
    pending?: Promise<void>;
  }

  export class AuthController {
    constructor (
      authSettings: AuthSettings,
      service: Service,
      loginButton: CustomLoginButton,
    );
    settings: AuthSettings;
    service: Service;
    serviceInfo: ServiceInfo | null;
    assets: ServiceAssets | null;
    loginButton: CustomLoginButton;
    /**
     * The platform: the service information URL the app gave, without its
     * fragment. A stored sign-in is used only with the platform it was made on.
     */
    readonly platform: string;
    languageCode: string;
    messages: KeyValue;
    stateChangeListeners: Array<(state: AuthStatePayload) => void>;

    init(): Promise<Service>;
    stopAuthRequest(msg: string): void;
    handleClick(): Promise<void>;
    getReturnURL(
      returnURL?: string | false,
      windowLocationForTest?: string,
      navigatorForTests?: string | Navigator,
    ): string | boolean;
    /** `overrides`: auth request fields for this request only; `previous`: state to return to if an account switch does not complete. */
    startAuthRequest(overrides?: Partial<AuthSettings['authRequest']>, previous?: AuthStatePayload): Promise<AuthRequestResponse>;
    /**
     * Log out: emits SIGNOUT once, forgets the active account (every
     * remembered account with `all`), re-initializes.
     */
    signOut(options?: { all?: boolean }): Promise<void>;
    /** The remembered accounts, most recently used first. */
    profiles(): Array<AuthProfile & { active: boolean; available: boolean }>;
    /** The signed-in account, or null. */
    currentProfile(): AuthProfile | null;
    /**
     * Switch account (`null`: the signed-in person's own account). A
     * remembered account with a valid access needs no sign-in; otherwise the
     * auth request runs again with `actAs`. Emits SWITCHING, ends in ACCEPTED,
     * or back on the previous account when the sign-in is refused.
     */
    switchTo(username: string | null): Promise<void>;
    /** Sign in to one more account (`actAs: 'allow'`), keeping the remembered ones. */
    addAccount(): Promise<void>;
    /** The requested permissions `accessInfo` does not cover (see `pryv.Auth.missingPermissions`). */
    missingPermissions(accessInfo: MissingPermissionsAccess): AuthRequestedPermission[];
    /** Account app profile URL, or null when it cannot be determined. */
    accountUrl(): string | null;
    /** Opens the account app in a new tab; returns the URL, or null. */
    openAccountApp(): string | null;
    set state(newState: AuthStatePayload);
    get state(): AuthStatePayload;
  }

  /**
   * Web-Storage-like store used by OAuth2Client to hold the per-flow PKCE verifier.
   */
  export type OAuth2ClientStorage = {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  };

  export type OAuth2ClientOptions = {
    /** Issuer / Pryv API base URL; discovery doc read from `<url>/.well-known/oauth-authorization-server`. */
    authorizationServer: string;
    /** App-account client id. */
    clientId: string;
    /** Registered redirect URI. */
    redirectUri: string;
    /** Consent-offer reference registered on the client, e.g. `'cmc:study-A'`. */
    scope?: string;
    /** Defaults to `globalThis.sessionStorage` (browser) or an in-memory store. */
    storage?: OAuth2ClientStorage;
    /** Seed a previously-persisted refresh token so `refresh()` works after a reload. */
    refreshToken?: string;
    /** Called with the NEW refresh token every time it rotates, to persist the minimal secret. */
    onTokenRotated?: (refreshToken: string) => void;
    /** Opt into RFC 9449 DPoP: token bound to a per-client ES256 key; `handleCallback()` / `refresh()` return a {@link SignedConnection}. */
    dpop?: boolean;
  };

  /**
   * Browser-side consumer of the Pryv OAuth2 authorization-code (PKCE) flow.
   */
  export class OAuth2Client {
    constructor(options: OAuth2ClientOptions);
    issuer: URL;
    clientId: string;
    redirectUri: string;
    scope?: string;
    /** Last raw token-endpoint response (access_token, scope, apiEndpoint, …). */
    lastTokenResponse: { [key: string]: unknown } | null;
    /** Build + navigate to the `/oauth2/authorize` URL; returns the URL. */
    redirectToAuthorize(options?: { state?: string; redirect?: (url: string) => void }): Promise<string>;
    /** Validate the callback, exchange the code (PKCE), return a Connection. */
    handleCallback(queryString: string): Promise<Connection>;
    /** Exchange the stored refresh token for a fresh Connection. */
    refresh(): Promise<Connection>;
  }

  /** What `missingPermissions` reads of an access (an `AccessInfo` fits). */
  export type MissingPermissionsAccess = {
    type?: string;
    permissions?: Array<Partial<Permission>>;
  } | null;

  /**
   * The requested stream permissions the access does not cover (empty when
   * covered): same `streamId` or `'*'`, level at least the requested one
   * (`read` < `contribute` < `manage`; `create-only` covered by
   * `create-only`, `contribute`, `manage`; `none` needs nothing). No
   * parent-stream coverage; feature permissions ignored; a personal access
   * covers everything.
   */
  export type MissingPermissions = (
    requestedPermissions: AuthRequestedPermission[],
    accessInfo: MissingPermissionsAccess,
  ) => AuthRequestedPermission[];

  export const Auth: {
    setupAuth: SetupAuth;
    AuthStates: AuthStates;
    AuthController: typeof AuthController;
    missingPermissions: MissingPermissions;
  }

  /**
   * The service information URL named by the `pryvServiceInfoUrl` query parameter of
   * `url` (default: the page), or undefined when absent, not an http(s) URL, or not
   * one of `allowedServiceInfoUrls` (when given).
   */
  export type getServiceInfoFromURL = (
    url?: string,
    options?: { allowedServiceInfoUrls?: string[] }
  ) => string | undefined;

  /**
   * Options of `pryv.Browser.CookieUtils`. Defaults: the whole site
   * (`path: '/'`), this exact host (no `domain`), `sameSite: 'Strict'`,
   * `secure` on https pages. Browsers refuse `sameSite: 'None'` without `secure`.
   */
  export type CookieOptions = {
    path?: string;
    secure?: boolean;
    sameSite?: 'Strict' | 'Lax' | 'None';
    domain?: string;
  };

  export type CookieUtils = {
    set<T = unknown>(cookieKey: string, value: T, expireInDays?: number, options?: CookieOptions): void;
    /** The copy with the shortest path when several are sent; undefined when absent or unreadable. */
    get<T = unknown>(cookieKey: string): T | undefined;
    del(cookieKey: string, options?: CookieOptions): void;
  };

  export const Browser: {
    LoginButton: typeof LoginButton;
    CookieUtils: CookieUtils;
    AuthStates: AuthStates;
    setupAuth: SetupAuth;
    serviceInfoFromUrl: getServiceInfoFromURL;
  }

  export type TokenAndAPIEndpoint = {
    endpoint: string;
    token: string | null;
  };

  /**
   * Decomposed form of an APIEndpoint, returned by
   * `pryv.utils.decomposeAPIEndpoint`. `host` is the canonical platform
   * host (no `<username>.` subdomain prefix in subdomain-style
   * deployments) — the same identity cross-account features (CMC
   * counterparty slugs, etc.) key on.
   */
  export type DecomposedAPIEndpoint = {
    token: string | null;
    username: string | null;
    host: string;
  };

  export const utils: {
    isBrowser(): boolean;
    /** @throws Error when the endpoint is not an http(s) URL with a token, host and path of their own grammar, or is ambiguous. */
    extractTokenAndAPIEndpoint(apiEndpoint: string): TokenAndAPIEndpoint;
    /** @throws Error when the token or the endpoint cannot be placed in an apiEndpoint unambiguously. */
    buildAPIEndpoint(tokenAndAPI: TokenAndAPIEndpoint): string;
    decomposeAPIEndpoint(apiEndpoint: string, serviceInfoApi: string): DecomposedAPIEndpoint;
    browserIsMobileOrTablet(navigator?: string | Navigator): boolean;
    cleanURLFromPrYvParams(url: string): string;
    getQueryParamsFromURL(url: string): KeyValue;
    /** @deprecated Use extractTokenAndAPIEndpoint instead */
    extractTokenAndApiEndpoint(apiEndpoint: string): TokenAndAPIEndpoint;
    /** @deprecated Use buildAPIEndpoint instead */
    buildPryvApiEndpoint(tokenAndAPI: TokenAndAPIEndpoint): string;
  }

  type version = string;

  let pryv: {
    Service: typeof Service;
    Connection: typeof Connection;
    OAuth2Client: typeof OAuth2Client;
    Auth: {
      setupAuth: SetupAuth;
      AuthStates: AuthStates;
      AuthController: typeof AuthController;
      missingPermissions: MissingPermissions;
    };
    Browser: {
      LoginButton: typeof LoginButton;
      CookieUtils: CookieUtils;
      AuthStates: AuthStates;
      setupAuth: SetupAuth;
      serviceInfoFromUrl: getServiceInfoFromURL;
    };
    // Reference the named export's type — a duplicated inline shape here
    // drifted from it once already (the deprecated aliases were missing),
    // which broke structural typing for add-ons taking the default export
    // (e.g. @pryv/socket.io's PryvLibrary).
    utils: typeof utils;
    PryvError: typeof PryvError;
    MfaRequiredError: typeof MfaRequiredError;
    ERRORS: typeof ERRORS;
    version: version;
    connectFromKey: typeof connectFromKey;
  };

  export default pryv;
}
