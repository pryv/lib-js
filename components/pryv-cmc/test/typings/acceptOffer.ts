/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: acceptInvite takes the offer already read and the pryv module.
import { readOffer, acceptInvite } from '@pryv/cmc';
import type { CmcOffer, CmcAcceptInviteResult } from '@pryv/cmc';

declare const conn: any;
declare const pryvModule: unknown;
const seen: unknown[] = [];

export async function consumerSide (url: string): Promise<void> {
  const offer: CmcOffer = await readOffer(url, { pryv: pryvModule });
  const accepted: CmcAcceptInviteResult = await acceptInvite(conn, url, {
    scopeStreamId: ':_cmc:apps:my-app',
    pryv: pryvModule,
    offer,
    features: { reach: offer.features.reach === true }
  });
  const chat: boolean | undefined = accepted.features.chat;
  const reach: boolean | undefined = accepted.features.reach;
  seen.push(chat, reach, accepted.dataGrantAccessId);
  await acceptInvite(conn, url, { scopeStreamId: ':_cmc:apps:my-app', pryv: pryvModule });
}
