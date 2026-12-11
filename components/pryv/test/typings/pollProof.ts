/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: the poll proof of an auth request,
// as an app turns it off in the browser flows and uses it headless.
import pryv from 'pryv';
import type { Service, AuthSettings, StateChange, Connection, AccessRequestPollOptions } from 'pryv';

export const optedOut: AuthSettings = {
  authRequest: { requestingAppId: 'my-app', requestedPermissions: [], pollProof: 'none' }
};
export const explicit: AuthSettings = {
  authRequest: { requestingAppId: 'my-app', requestedPermissions: [], pollProof: 'S256' }
};
// @ts-expect-error only 'S256' or 'none'
export const wrong: AuthSettings = { authRequest: { requestingAppId: 'my-app', requestedPermissions: [], pollProof: false } };

export async function headless (service: Service): Promise<Connection> {
  const env = await service.startAccessRequest(explicit.authRequest, { pollProof: true });
  const method: 'S256' | undefined = env.pollChallengeMethod;
  const options: AccessRequestPollOptions = { pollVerifier: env.pollVerifier };
  await service.pollAccessRequest(env.poll, options);
  if (method == null) return service.connectFromKey(env.key);
  return service.connectFromKey(env.key, options);
}

export function elsewhere (key: string, pollVerifier: string): Promise<Connection> {
  return pryv.connectFromKey(key, 'https://reg.example.com/service/info', undefined, { pollVerifier });
}

export function onNeedSignin (state: StateChange<'NEED_SIGNIN'>): boolean {
  return state.pollChallengeMethod === 'S256';
}

export async function feature (service: Service): Promise<boolean> {
  const info = await service.info();
  return info.features?.accessRequestPollChallenge?.required === true &&
    pryv.ERRORS.POLL_VERIFIER_REQUIRED === 'poll-verifier-required';
}
