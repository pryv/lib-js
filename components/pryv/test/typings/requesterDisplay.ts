/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
// Compiled (never run) by typings.test.js: the declared requester display of
// an auth request, as an app sends it and reads the echo.
import type { Service, AuthSettings, AuthRequesterDisplay, StateChange, AuthRequestResponse } from 'pryv';

const plain: AuthRequesterDisplay = { name: 'Cycle Intelligence' };
const localized: AuthRequesterDisplay = {
  name: { en: 'Cycle Intelligence', fr: 'Intelligence du cycle' },
  logoUri: 'https://cdn.example.com/logo.png',
  purpose: { en: 'Tracks your cycle', fr: 'Suit votre cycle' }
};
// @ts-expect-error the name is required
const nameless: AuthRequesterDisplay = { logoUri: 'https://cdn.example.com/logo.png' };

export const settings: AuthSettings = {
  authRequest: {
    requestingAppId: 'cycle-intelligence',
    requestedPermissions: [],
    requesterDisplay: localized
  }
};

export async function start (service: Service): Promise<string | undefined> {
  const env = await service.startAccessRequest({ ...settings.authRequest, requesterDisplay: plain });
  const name = env.requesterDisplay?.name;
  return typeof name === 'string' ? name : name?.en;
}

export function onNeedSignin (state: StateChange<'NEED_SIGNIN'>): string | undefined {
  return state.requesterDisplay?.logoUri;
}

export function fromResponse (res: AuthRequestResponse): boolean {
  return res.requesterDisplay != null && nameless != null;
}
