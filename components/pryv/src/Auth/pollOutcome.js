/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
const AuthStates = require('./AuthStates');
const pollProof = require('../lib/pollProof');

/**
 * States built from the answer to an auth-request poll, shared by the popup
 * (AuthController) and the redirect (LoginButton) paths so both emit the
 * same shapes.
 */
module.exports = {
  invalidAuthUrlError,
  invalidAuthUrlState,
  refusedState,
  unreadableAnswerState,
  verifierRequiredState
};

/**
 * The ERROR state for an accepted request whose credentials the core withheld
 * because the poll did not show the request's verifier (see `pollProof.isWithheld`):
 * never an AUTHORIZED state without credentials.
 * @returns {Object}
 */
function verifierRequiredState () {
  const error = pollProof.verifierRequiredError();
  return { status: AuthStates.ERROR, message: 'Poll verifier required', error };
}

/**
 * The REFUSED state for a refused auth request: the core's `reasonId`
 * (e.g. `REFUSED_BY_USER`, `REFUSED_MANDATORY_CONSENT`) and `message`, with
 * the service info. Nothing else of the answer is kept.
 * @param {Object} body - the poll answer (`status: 'REFUSED'`)
 * @param {Object} [serviceInfo]
 * @returns {Object}
 */
function refusedState (body, serviceInfo) {
  return { status: AuthStates.REFUSED, reasonId: body?.reasonId, message: body?.message, serviceInfo };
}

/**
 * The ERROR state for a poll answer without a `status` (unknown or expired
 * key, a server error body, no body): nothing the sign-in button can show.
 * @param {Object} [body] - the poll answer
 * @returns {Object}
 */
function unreadableAnswerState (body) {
  return { status: AuthStates.ERROR, message: 'Cannot fetch result', error: body?.error ?? body };
}

/** An auth request or a poll answered with an auth page URL that is not http(s). */
function invalidAuthUrlError () {
  return Object.assign(new Error('Invalid auth URL'), { id: 'invalid-auth-url' });
}

function invalidAuthUrlState () {
  const error = invalidAuthUrlError();
  return { status: AuthStates.ERROR, message: error.message, error };
}
