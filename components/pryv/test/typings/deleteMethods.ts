/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: the parameters and the two answers of
// events.delete and streams.delete (trashed item, then deletion for good).
import type { Connection, Event, Stream, ItemDeletion, APICallMethods } from 'pryv';

type EventsDeleteRes = APICallMethods['events.delete']['res'];
type StreamsDeleteRes = APICallMethods['streams.delete']['res'];
type StreamsDeleteParams = APICallMethods['streams.delete']['params'];

// events.delete: first call, the trashed event
export const trashedEvent: EventsDeleteRes = {
  event: {
    id: 'ev1',
    streamIds: ['diary'],
    type: 'note/txt',
    time: 1735689600,
    content: 'hello',
    trashed: true
  } as Event
};
// events.delete on a trashed event: the deletion
export const eventDeletion: EventsDeleteRes = { eventDeletion: { id: 'ev1' } };
export const withIntegrity: ItemDeletion = { id: 'ev1', deleted: 1735689600, integrity: 'EVENT:0:sha256-abc' };

// streams.delete: the parameter is mergeEventsWithParent, a boolean, optional
export const trash: StreamsDeleteParams = { id: 'diary' };
export const merge: StreamsDeleteParams = { id: 'diary', mergeEventsWithParent: true };
export const drop: StreamsDeleteParams = { id: 'diary', mergeEventsWithParent: false };
// @ts-expect-error a boolean, not a string
export const asString: StreamsDeleteParams = { id: 'diary', mergeEventsWithParent: 'true' };
// @ts-expect-error mergeEventsWithParents (plural) is not a parameter
export const plural: StreamsDeleteParams = { id: 'diary', mergeEventsWithParents: true };

export const trashedStream: StreamsDeleteRes = { stream: { id: 'diary', name: 'Diary', trashed: true } as Stream };
export const streamDeletion: StreamsDeleteRes = {
  streamDeletion: { id: 'diary' },
  updatedEvents: [
    { id: 'ev1', action: 'mergedToParent' },
    { id: 'ev2', action: 'deleted' },
    { id: 'ev3', action: 'updatedStreamIds' }
  ]
};
export const badAction: StreamsDeleteRes = {
  streamDeletion: { id: 'diary' },
  // @ts-expect-error not an action
  updatedEvents: [{ id: 'ev1', action: 'moved' }]
};

export async function deleteEventForGood (conn: Connection, id: string): Promise<ItemDeletion | null> {
  const first = await conn.apiOne('events.delete', { id });
  if ('eventDeletion' in first) return first.eventDeletion;
  const trashed: Event = first.event;
  const second = await conn.apiOne('events.delete', { id: trashed.id });
  return 'eventDeletion' in second ? second.eventDeletion : null;
}

// apiOne with an expected key: any key of either answer (it throws when the key is missing)
export async function expectedKeys (conn: Connection): Promise<[Event, ItemDeletion, Stream, ItemDeletion]> {
  const event: Event = await conn.apiOne('events.delete', { id: 'ev1' }, 'event');
  const deletion: ItemDeletion = await conn.apiOne('events.delete', { id: 'ev1' }, 'eventDeletion');
  const stream: Stream = await conn.apiOne('streams.delete', { id: 'diary' }, 'stream');
  const streamDel: ItemDeletion = await conn.apiOne('streams.delete', { id: 'diary', mergeEventsWithParent: false }, 'streamDeletion');
  // @ts-expect-error not a key of either answer
  await conn.apiOne('events.delete', { id: 'ev1' }, 'stream');
  return [event, deletion, stream, streamDel];
}

// a method with a single answer shape keeps its key typing
export async function singleShape (conn: Connection): Promise<ItemDeletion> {
  return await conn.apiOne('accesses.delete', { id: 'acc1' }, 'accessDeletion');
}
