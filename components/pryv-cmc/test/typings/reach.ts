/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: relationship reach on accept and turned off.
import { createInvite, readOffer, acceptInvite, turnReachOff, listAcceptedRelationships, listRelationships, reachId, counterpartySlug, errorIds, CmcError } from '@pryv/cmc';
import type { CmcTurnReachOffResult, CmcErrorId, CmcReachIdEntry } from '@pryv/cmc';

declare const conn: any;
const seen: unknown[] = [];

export async function providerSide (): Promise<void> {
  await createInvite(conn, {
    appCode: 'practice',
    scopeStreamId: ':_cmc:apps:practice',
    displayName: 'Practice',
    requestedPermissions: [{ streamId: 'diary', level: 'read' }],
    accessType: 'app',
    features: { reach: true }
  });
}

export async function requestingSide (): Promise<void> {
  const { relationships } = await listRelationships(conn, { scopeStreamId: ':_cmc:apps:practice' });
  try {
    const ids: CmcReachIdEntry | null = await reachId(conn, relationships[0].relationshipEventId);
    if (ids != null) seen.push(ids.id, ids.scope, ids.reach === true, ids.sameCore === true);
  } catch (err) {
    if (err instanceof CmcError && err.id === errorIds.REACH_RATE_LIMITED) seen.push(err.id);
  }
}

export async function consumerSide (url: string): Promise<void> {
  const offer = await readOffer(url);
  const offered: boolean | undefined = offer.features.reach;
  try {
    await acceptInvite(conn, url, { scopeStreamId: ':_cmc:apps:my-app', features: { reach: offered === true } });
  } catch (err) {
    if (err instanceof CmcError && err.id === errorIds.REACH_NOT_OFFERED) seen.push(err.id);
  }
  const [rel] = await listAcceptedRelationships(conn);
  const reach: boolean | undefined = rel.features.reach;
  seen.push(reach);
  const counterparty = rel.counterparty;
  if (counterparty != null && 'username' in counterparty) {
    const off: CmcTurnReachOffResult = await turnReachOff(conn, {
      scopeStreamId: rel.scopeStreamId,
      peerSlug: counterpartySlug(counterparty)
    });
    if (off.childrenLeft != null && off.retrying === true) seen.push(off.childrenLeft.length);
    if (off.peerNotified === false) seen.push(off.deliveryFailure?.reason);
  }
  await turnReachOff(conn, { collectorStreamId: ':_cmc:apps:my-app:collectors:dr--pryv-me', waitForCompletion: false });
  const ids: CmcErrorId[] = [
    errorIds.REACH_FORBIDDEN,
    errorIds.REACH_RATE_LIMITED,
    errorIds.REACH_STAMP_REFUSED,
    errorIds.SCOPE_UPDATE_FEATURE_REFUSED,
    errorIds.SCOPE_UPDATE_REACH_CHILDREN_LEFT
  ];
  seen.push(ids);
}
