/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: events.get parameters are all
// optional, and `includeDeletions` has the API's spelling.
import type { EventQueryParams, EventQueryParamsStreamQuery } from 'pryv';

export const none: EventQueryParams = {};
export const some: EventQueryParams = { streams: ['heart'], limit: 10 };
export const deletions: EventQueryParams = { modifiedSince: 1700000000, includeDeletions: true };
export const query: EventQueryParamsStreamQuery = { streams: { any: ['heart'] }, sortAscending: true };
// @ts-expect-error the old misspelling is not a parameter
export const misspelled: EventQueryParams = { includeDeletion: true };
// @ts-expect-error `tags` is not an events.get parameter of the v2 API
export const tagged: EventQueryParams = { tags: ['x'] };
