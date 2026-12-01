/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
module.exports = get;
module.exports.loginLabel = loginLabel;

const Messages = {
  LOADING: {
    en: '...'
  },
  ERROR: {
    en: 'Error',
    fr: 'Erreur'
  },
  LOGIN: {
    en: 'Signin',
    fr: 'Login'
  },
  // The sign-in button's label: `{LOGIN}` is the LOGIN message, `{serviceName}`
  // the platform's name. A service may define it per language.
  LOGIN_LABEL: {
    en: '{LOGIN}: {serviceName}'
  },
  SIGNOUT_CONFIRM: {
    en: 'Logout?',
    fr: 'Se déconnecter ?'
  },
  MENU_TITLE: {
    en: 'Account',
    fr: 'Compte'
  },
  LOGOUT: {
    en: 'Log out',
    fr: 'Se déconnecter'
  },
  MANAGE_ACCOUNT: {
    en: 'Manage my account',
    fr: 'Gérer mon compte'
  },
  APP: {
    en: 'app',
    fr: 'app'
  },
  CLOSE: {
    en: 'Close',
    fr: 'Fermer'
  },
  CANCEL: {
    en: 'Cancel',
    fr: 'Annuler'
  },
  LOGOUT_ALL: {
    en: 'Log out of all accounts',
    fr: 'Se déconnecter de tous les comptes'
  },
  MANAGE_ACCOUNT_OF: {
    en: 'Manage {username}\'s account',
    fr: 'Gérer le compte de {username}'
  },
  USE_FOR: {
    en: 'Use this app for',
    fr: 'Utiliser cette app pour'
  },
  ME: {
    en: 'me',
    fr: 'moi'
  },
  VIA: {
    en: 'via',
    fr: 'via'
  },
  ACTING_AS: {
    en: 'acting as',
    fr: 'pour le compte'
  },
  SWITCH_BACK: {
    en: 'Switch back to {username}',
    fr: 'Revenir à {username}'
  },
  SWITCHING: {
    en: 'Switching...',
    fr: 'Changement...'
  },
  OTHER_ACCOUNT: {
    en: 'Another account...',
    fr: 'Un autre compte...'
  },
  UNAVAILABLE: {
    en: 'no longer available',
    fr: 'plus disponible'
  }
};

/**
 * Messages for a language. `definitions` (a service's own messages) override
 * the defaults key by key, so a key the service does not define still has
 * its default text.
 */
function get (languageCode, definitions) {
  const myMessages = Object.assign({}, Messages, definitions || {});
  // the key the assets of existing services use
  if (definitions?.LOGOUT_CONFIRM && !definitions.SIGNOUT_CONFIRM) myMessages.SIGNOUT_CONFIRM = definitions.LOGOUT_CONFIRM;
  const res = {};
  Object.keys(myMessages).forEach((key) => {
    res[key] = myMessages[key][languageCode] || myMessages[key].en;
  });
  return res;
}

/**
 * The sign-in button's label from resolved `messages`: their `LOGIN_LABEL`
 * format with `{LOGIN}` and `{serviceName}` filled in. A format that is not a
 * string falls back to the default one.
 */
function loginLabel (messages, serviceName) {
  const format = typeof messages.LOGIN_LABEL === 'string' ? messages.LOGIN_LABEL : Messages.LOGIN_LABEL.en;
  const values = { LOGIN: messages.LOGIN, serviceName };
  return format.replace(/\{(LOGIN|serviceName)\}/g, (_m, key) => values[key] ?? '');
}
