/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: timeout and cancellation options of a
// connection, of a call and of a service, and the TimeoutError.
import { Connection, Service, TimeoutError } from 'pryv';
import type { RequestOptions } from 'pryv';

declare const conn: Connection;
const controller = new AbortController();

conn.options.timeoutMs = 30000;
conn.options.signal = controller.signal;
conn.options.signal = null;

const perCall: RequestOptions = { signal: controller.signal, timeoutMs: 5000 };
export const several: RequestOptions = { signal: [controller.signal, AbortSignal.timeout(1000)] };

export async function calls (): Promise<void> {
  await conn.api([{ method: 'events.get', params: {} }], undefined, perCall);
  await conn.apiOne('events.get', {}, 'events', perCall);
  await conn.apiOne('streams.get', {}, undefined, { timeoutMs: 0 });
  await conn.accessInfo(false, perCall);
  await conn.get('events', { limit: 1 }, perCall);
  await conn.post('', [], perCall);
  await conn.getEventsStreamed({ limit: 10 }, () => {}, { timeoutMs: 0 });
  await conn.addPointsToHFEvent('ev', ['deltaTime', 'value'], [[0, 1]], perCall);
  const service = new Service('https://reg.pryv.me/service/info', undefined, { timeoutMs: 10000 });
  service.options.timeoutMs = 2000;
  await service.info();
}

export function isTimeout (err: unknown): boolean {
  return err instanceof TimeoutError && err.name === 'TimeoutError' && err.timeoutMs > 0;
}
