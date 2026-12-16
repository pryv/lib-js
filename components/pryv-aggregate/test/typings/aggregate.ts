/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: sources, getEvents (object and
// function params, cursor), the iterator, getStreams, error kinds.
import { Connection } from 'pryv';
import { Aggregate, classifyError } from '@pryv/aggregate';
import type { AggregateCursor, SourceError, SourceErrorKind, SourcedEvent } from '@pryv/aggregate';

declare const conn: Connection;
const seen: unknown[] = [];

export async function read (): Promise<void> {
  const aggregate = new Aggregate([
    'https://token@alice.example.com/',
    conn,
    { key: 'patient-3', apiEndpoint: 'https://token@carol.example.com/' },
    { key: 'patient-4', connection: conn }
  ], { concurrency: 4, onError: 'partial' });
  for (const source of aggregate.sources) seen.push(source.key, source.connection.endpoint);

  const controller = new AbortController();
  const first = await aggregate.getEvents(
    { streams: ['heart'], types: ['frequency/bpm'], limit: 50 },
    { signal: controller.signal, timeoutMs: 10000 }
  );
  for (const { source, event } of first.events) seen.push(source, event.id, event.time);
  const failures: SourceError[] = first.errors;
  for (const e of failures) {
    const kind: SourceErrorKind = e.kind;
    seen.push(e.source, kind, e.id, e.status, e.message);
  }
  const complete: boolean = first.complete;
  const cursor: AggregateCursor | null = first.cursor;
  seen.push(complete);
  if (cursor != null) {
    await aggregate.getEvents({ streams: ['heart'], limit: 50 }, { cursor });
  }

  await aggregate.getEvents((source) => source.key === 'patient-4' ? null : { streams: { any: ['heart'] } }, { limit: 20, sortAscending: true });

  const iterator = aggregate.eventsIterator({ fromTime: 0, toTime: 1700000000 }, { pageSize: 100 });
  for await (const item of iterator) {
    const sourced: SourcedEvent = item;
    seen.push(sourced.event.type);
  }
  seen.push(iterator.errors.length, iterator.cursor());

  const streams = await aggregate.getStreams({ state: 'all' }, { onError: 'throw' });
  for (const { source, streams: list } of streams.streams) seen.push(source, list.map((s) => s.id));

  // @ts-expect-error skip is owned by the aggregate (use the cursor)
  await aggregate.getEvents({ skip: 10 });
  // @ts-expect-error deletions are not aggregated
  await aggregate.getEvents({ includeDeletions: true });

  // @ts-expect-error a source object needs a connection or an API endpoint
  seen.push(new Aggregate([{ key: 'nothing' }]));
  // @ts-expect-error not both
  seen.push(new Aggregate([{ connection: conn, apiEndpoint: 'https://token@alice.example.com/' }]));

  seen.push(classifyError(new Error('x')).kind);
}
