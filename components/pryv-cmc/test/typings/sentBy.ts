/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: the shapes of a group member's `sentBy`, and the
// counterparty identity / authorship error ids.
import { errorIds, CmcError } from '@pryv/cmc';
import type { ChatMessageContent, ChatSentBy, CmcErrorId } from '@pryv/cmc';

// What a patient receives, per group setting.
export const asMember: ChatMessageContent = { content: 'Hi', from: { username: 'practice', host: 'pryv.example' }, sentBy: { username: 'dr-who', host: 'pryv.example' } };
export const asPseudonym: ChatMessageContent = { content: 'Hi', from: { username: 'practice', host: 'pryv.example' }, sentBy: { pseudonym: 'mp_AAAAAAAAAAAAAAAAAAAAAA' } };
export const asNone: ChatMessageContent = { content: 'Hi', from: { username: 'practice', host: 'pryv.example' } };

// The group's own copy keeps the account, with what was disclosed.
export const groupCopy: ChatSentBy = { username: 'dr-who', host: 'pryv.example', disclosure: 'pseudonym', pseudonym: 'mp_AAAAAAAAAAAAAAAAAAAAAA' };
export const groupCopyNone: ChatSentBy = { username: 'dr-who', host: 'pryv.example', disclosure: 'none' };

// @ts-expect-error a pseudonym alone never carries `disclosure`
export const mixed: ChatSentBy = { pseudonym: 'mp_AAAAAAAAAAAAAAAAAAAAAA', disclosure: 'none' };

export function usernameLength (content: ChatMessageContent): number {
  // @ts-expect-error `sentBy.username` may be absent (a pseudonym, or no sentBy at all)
  return content.sentBy.username.length;
}

export function teamLabel (sentBy: ChatSentBy | undefined): string {
  if (sentBy == null) return 'the team';
  if (sentBy.username != null) return sentBy.username + '@' + sentBy.host;
  return 'a team member (' + (sentBy.pseudonym ?? '').slice(3, 9) + ')';
}

export const identityIds: CmcErrorId[] = [
  errorIds.COUNTERPARTY_UNVERIFIED,
  errorIds.COUNTERPARTY_VERIFICATION_UNAVAILABLE,
  errorIds.CAPABILITY_OFFER_NOT_MINTED,
  errorIds.INCOMING_ACCEPT_GRANT_MISMATCH,
  errorIds.INCOMING_ACCEPT_GRANT_UNREADABLE,
  errorIds.BACK_CHANNEL_ENDPOINT_MISMATCH,
  errorIds.MINT_IDENTITY_UNAVAILABLE,
  errorIds.PROTECTED_STREAM_GRANT,
  errorIds.COUNTERPARTY_NOT_AUTHOR
];

export function retryLater (err: unknown): boolean {
  return err instanceof CmcError && (err.id === errorIds.COUNTERPARTY_VERIFICATION_UNAVAILABLE || err.id === errorIds.INCOMING_ACCEPT_GRANT_UNREADABLE);
}
