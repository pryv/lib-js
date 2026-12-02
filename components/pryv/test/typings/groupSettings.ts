/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: a group account's settings (account.getGroupSettings /
// account.setGroupSettings), as a server sends them.
import type { Connection, GroupSettings, MemberAttribution } from 'pryv';

export const answer: GroupSettings = { memberAttribution: 'member' };
// @ts-expect-error not one of the three modes
export const unknownMode: GroupSettings = { memberAttribution: 'anonymous' };

export async function usePseudonyms (conn: Connection): Promise<MemberAttribution> {
  const current: GroupSettings = await conn.apiOne('account.getGroupSettings', {}, 'groupSettings');
  if (current.memberAttribution === 'pseudonym') return current.memberAttribution;
  const after = await conn.apiOne('account.setGroupSettings', { memberAttribution: 'pseudonym' }, 'groupSettings');
  return after.memberAttribution;
}
