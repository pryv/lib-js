/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: the relationship records, member chat replies, membership revoke.
import {
  listRelationships, revokeMembership, sendChat, errorIds, ET_RELATIONSHIP, CmcError
} from '@pryv/cmc';
import type { RelationshipRosterEntry, ChatMessageContent, ChatSentBy, RevokeResult, CmcActor } from '@pryv/cmc';

export const type: 'consent/relationship-cmc' = ET_RELATIONSHIP;

export async function roster (membership: any): Promise<CmcActor[]> {
  const { relationships, truncated } = await listRelationships(membership, {
    scopeStreamId: ':_cmc:apps:practice:team-a', state: 'all', limit: 100
  });
  const older = truncated
    ? await listRelationships(membership, { scopeStreamId: ':_cmc:apps:practice:team-a', toTime: relationships[relationships.length - 1].time ?? 0 })
    : { relationships: [] as RelationshipRosterEntry[], truncated: false };
  return relationships.concat(older.relationships)
    .filter((r) => r.state === 'live' && r.peerSlug != null)
    .map((r) => r.counterparty)
    .filter((c): c is CmcActor => c != null);
}

export const ended: RelationshipRosterEntry['endedBy'] = 'counterparty';
// a value a newer core may write is still accepted
export const later: RelationshipRosterEntry['state'] = 'some-later-state';

// `from` is the author; `sentBy` is shown under it, never in its place.
export function author (content: ChatMessageContent): string {
  const label = (a: CmcActor): string => a.username + '@' + a.host;
  const member = (s: ChatSentBy): string => 'username' in s && s.username != null ? label(s) : 'a team member (' + s.pseudonym + ')';
  if (content.from != null) {
    return content.sentBy != null ? label(content.from) + ', written by ' + member(content.sentBy) : label(content.from);
  }
  return content.sentBy != null ? member(content.sentBy) : 'me';
}

export async function reply (membership: any, peerSlug: string): Promise<string | null> {
  try {
    const { chatEventId } = await sendChat(membership, { scopeStreamId: ':_cmc:apps:practice:team-a', peerSlug, content: 'Hello' });
    return chatEventId;
  } catch (err: any) {
    if (err?.innerObject?.data?.id === errorIds.MEMBER_CHAT_RATE_LIMITED) return null;
    throw err;
  }
}

export async function offboard (admin: any): Promise<string> {
  try {
    const r: RevokeResult = await revokeMembership(admin, {
      membershipAccessId: 'membership-1', scopeStreamId: ':_cmc:apps:practice', completionTimeoutMs: 30000
    });
    return r.status;
  } catch (err) {
    if (err instanceof CmcError && err.id === errorIds.REVOKE_FORBIDDEN) return 'use the personal token';
    throw err;
  }
}
