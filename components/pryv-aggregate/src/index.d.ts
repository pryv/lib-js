declare module '@pryv/aggregate' {
  import type { Connection, Event, Stream, RequestOptions, EventQueryParamsStreamQuery } from 'pryv';

  /** An API endpoint (`https://{token}@host/...`), a connection, or either with an explicit key. */
  export type SourceInput =
    | string
    | Connection
    | { key?: string; connection: Connection; apiEndpoint?: never }
    | { key?: string; apiEndpoint: string; connection?: never };

  /** `key` is the token-less endpoint unless one was given. */
  export type Source = { readonly key: string; readonly connection: Connection };

  export type SourceErrorKind = 'auth' | 'wrong-core' | 'network' | 'timeout' | 'api' | 'paging-limit';

  export type SourceError = {
    /** The key of the source that failed. */
    source: string;
    kind: SourceErrorKind;
    /** API error id when the server gave one, e.g. 'invalid-access-token'. */
    id?: string;
    status?: number;
    message: string;
    /** The error as thrown by the connection. */
    error: unknown;
  };

  export type AggregateOptions = {
    /** Requests in flight at once, over all sources. Default 6. */
    concurrency?: number;
    /** 'partial' (default): per-source errors in the result. 'throw': the first error rejects. */
    onError?: 'partial' | 'throw';
    /** The `pryv` module, where `require('pryv')` is not available. */
    pryv?: { Connection: typeof Connection };
  };

  /** `events.get` params without the ones the aggregate owns or refuses. */
  export type AggregateEventsParams = Omit<EventQueryParamsStreamQuery, 'skip' | 'includeDeletions'>;

  export type AggregateCursor = {
    v: 1;
    sortAscending: boolean;
    sources: { [key: string]: { skip: number; exhausted: boolean } };
  };

  export type AggregateEventsCallOptions = RequestOptions & {
    /** Global limit (the function form of params; the object form reads `params.limit` first). */
    limit?: number;
    /** Order (the function form of params; the object form reads `params.sortAscending` first). */
    sortAscending?: boolean;
    /** `limit` of each page request. */
    pageSize?: number;
    /** Continue a previous read with the same params. */
    cursor?: AggregateCursor | null;
    onError?: 'partial' | 'throw';
  };

  export type SourcedEvent = { source: string; event: Event };

  export type AggregateEventsResult = {
    events: SourcedEvent[];
    errors: SourceError[];
    complete: boolean;
    /** null when every source was read to its end. */
    cursor: AggregateCursor | null;
  };

  export type AggregateEventsIterator = AsyncIterableIterator<SourcedEvent> & {
    readonly errors: SourceError[];
    cursor(): AggregateCursor | null;
  };

  export type AggregateStreamsParams = { parentId?: string; state?: 'default' | 'all' };

  export type AggregateStreamsResult = {
    streams: Array<{ source: string; streams: Stream[] }>;
    errors: SourceError[];
    complete: boolean;
  };

  export type AggregateParams = AggregateEventsParams | ((source: Source) => AggregateEventsParams | null);

  export class Aggregate {
    constructor(sources: SourceInput[], options?: AggregateOptions);
    readonly sources: ReadonlyArray<Source>;
    readonly options: Readonly<{ concurrency: number; onError: 'partial' | 'throw' }>;
    getEvents(params?: AggregateParams, options?: AggregateEventsCallOptions): Promise<AggregateEventsResult>;
    eventsIterator(params?: AggregateParams, options?: AggregateEventsCallOptions): AggregateEventsIterator;
    getStreams(
      params?: AggregateStreamsParams,
      options?: RequestOptions & { onError?: 'partial' | 'throw' }
    ): Promise<AggregateStreamsResult>;
  }

  export function classifyError(error: unknown): { kind: SourceErrorKind; id?: string; status?: number };
}
