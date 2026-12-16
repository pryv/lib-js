/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, expect */

const path = require('path');
const ts = require('typescript');

/**
 * [TYPX] The declarations match what an app receives. The fixtures under
 * `typings/` are compiled (strict) against `src/index.d.ts`; a declaration
 * that drifts from the runtime shape makes them fail to compile.
 */
describe('[TYPX] typings', function () {
  this.timeout(60000);

  function compile (fixture) {
    const file = path.join(__dirname, 'typings', fixture);
    const program = ts.createProgram([path.join(__dirname, '../src/index.d.ts'), file], {
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      moduleResolution: ts.ModuleResolutionKind.Node10,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
      types: []
    });
    return ts.getPreEmitDiagnostics(program)
      .filter((d) => d.file != null && path.resolve(d.file.fileName) === file)
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  }

  it('[TYP1] ACCEPTED: apiEndpoint and username are optional (absent from a popup sign-in state)', function () {
    expect(compile('acceptedState.ts')).to.deep.equal([]);
  });

  it('[TYP2] account auto-deletion: get / set parameters and answer, features.autoDeletion in service info', function () {
    expect(compile('autoDeletion.ts')).to.deep.equal([]);
  });

  it('[TYP3] stored sign-in permissions check: INITIALIZED reasonId / missingPermissions, Auth.missingPermissions', function () {
    expect(compile('authPermissions.ts')).to.deep.equal([]);
  });

  it('[TYP4] the platform of a controller and of a stored sign-in', function () {
    expect(compile('storedPlatform.ts')).to.deep.equal([]);
  });

  it('[TYP5] account emails: entries of account.get / account.update, optional verificationCooldownUntil', function () {
    expect(compile('accountEmails.ts')).to.deep.equal([]);
  });

  it('[TYP6] events.delete / streams.delete: mergeEventsWithParent, trashed item or deletion answer, apiOne keys', function () {
    expect(compile('deleteMethods.ts')).to.deep.equal([]);
  });

  it('[TYP7] requesterDisplay: request field, startAccessRequest echo, NEED_SIGNIN state, auth response', function () {
    expect(compile('requesterDisplay.ts')).to.deep.equal([]);
  });

  it('[TYP8] group settings: account.getGroupSettings / setGroupSettings answer and memberAttribution', function () {
    expect(compile('groupSettings.ts')).to.deep.equal([]);
  });

  it('[TYP9] request timeout and cancellation: connection / call / service options, TimeoutError', function () {
    expect(compile('requestOptions.ts')).to.deep.equal([]);
  });

  it('[TYPA] poll proof: pollProof setting, startAccessRequest option and envelope, pollVerifier options, service-info feature', function () {
    expect(compile('pollProof.ts')).to.deep.equal([]);
  });

  it('[TYPB] events.get params: every field optional, includeDeletions spelled as the API does', function () {
    expect(compile('eventQueryParams.ts')).to.deep.equal([]);
  });
});
