/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, expect */

const Messages = require('../src/Auth/LoginMessages');

describe('[MSGX] LoginMessages', function () {
  it('[MSGA] returns English messages by default', function () {
    const msgs = Messages('en');
    expect(msgs.LOADING).to.equal('...');
    expect(msgs.ERROR).to.equal('Error');
    expect(msgs.LOGIN).to.equal('Signin');
    expect(msgs.SIGNOUT_CONFIRM).to.equal('Logout?');
  });

  it('[MSGB] returns French messages when available', function () {
    const msgs = Messages('fr');
    expect(msgs.ERROR).to.equal('Erreur');
    expect(msgs.LOGIN).to.equal('Login');
    expect(msgs.SIGNOUT_CONFIRM).to.equal('Se déconnecter ?');
  });

  it('[MSGC] falls back to English for unavailable language', function () {
    const msgs = Messages('de');
    expect(msgs.LOADING).to.equal('...');
    expect(msgs.ERROR).to.equal('Error');
  });

  it('[MSGD] uses custom definitions when provided', function () {
    const customDefs = {
      LOADING: { en: 'Loading...', fr: 'Chargement...' },
      CUSTOM: { en: 'Custom Message', fr: 'Message personnalisé' }
    };
    const msgs = Messages('en', customDefs);
    expect(msgs.LOADING).to.equal('Loading...');
    expect(msgs.CUSTOM).to.equal('Custom Message');
  });

  it('[MSGE] custom definitions fall back to English', function () {
    const customDefs = {
      TEST: { en: 'English only' }
    };
    const msgs = Messages('fr', customDefs);
    expect(msgs.TEST).to.equal('English only');
  });

  it('[MSGF] keys a service does not define keep their default text', function () {
    // a service's message asset written before the account menu existed
    const msgs = Messages('fr', { LOADING: { en: 'Loading...' } });
    expect(msgs.LOADING).to.equal('Loading...');
    expect(msgs.LOGOUT).to.equal('Se déconnecter');
    expect(msgs.MANAGE_ACCOUNT).to.equal('Gérer mon compte');
  });

  it('[MSGG] the button label defaults to "<LOGIN>: <service name>"', function () {
    expect(Messages.loginLabel(Messages('en'), 'Pryv Lab')).to.equal('Signin: Pryv Lab');
    // a service's messages written before LOGIN_LABEL existed keep the same label
    const msgs = Messages('fr', { LOADING: { en: '...' }, LOGIN: { en: 'Sign in', fr: 'Se connecter' } });
    expect(Messages.loginLabel(msgs, 'Pryv Lab')).to.equal('Se connecter: Pryv Lab');
  });

  it('[MSGH] a service sets the button label format per language', function () {
    const defs = {
      LOGIN: { en: 'Sign in', fr: 'Se connecter' },
      LOGIN_LABEL: { en: '{LOGIN} with {serviceName}', fr: '{LOGIN} avec {serviceName}' }
    };
    expect(Messages.loginLabel(Messages('en', defs), 'HDS')).to.equal('Sign in with HDS');
    expect(Messages.loginLabel(Messages('fr', defs), 'HDS')).to.equal('Se connecter avec HDS');
    // a language the service does not define uses its English format
    expect(Messages.loginLabel(Messages('de', defs), 'HDS')).to.equal('Sign in with HDS');
  });

  it('[MSGI] the label fills placeholders literally', function () {
    const msgs = Messages('en', { LOGIN_LABEL: { en: '{serviceName}: {LOGIN} {other}' } });
    expect(Messages.loginLabel(msgs, '$& $1')).to.equal('$& $1: Signin {other}');
  });
});
