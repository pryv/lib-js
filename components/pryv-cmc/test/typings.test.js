/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, expect */

const path = require('path');
const ts = require('typescript');

/**
 * [CMCTY] The declarations match what the helpers return. The fixtures under
 * `typings/` are compiled (strict) against `src/index.d.ts`.
 */
describe('[CMCTY] typings', function () {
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
      lib: ['lib.es2022.d.ts'],
      types: []
    });
    return ts.getPreEmitDiagnostics(program)
      .filter((d) => d.file != null && path.resolve(d.file.fileName) === file)
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  }

  it('[CMCTY1] RelationshipRecord: counterparty includes the legacy { apiEndpoint } form; withdrawal `by` accepts known and later values', function () {
    expect(compile('relationshipRecord.ts')).to.deep.equal([]);
  });

  it('[CMCTY2] group membership: member and administrator helpers, offer flags, error ids', function () {
    expect(compile('membership.ts')).to.deep.equal([]);
  });

  it('[CMCTY3] readOffer: capabilityState is open, consumed, invalidated or null', function () {
    expect(compile('offer.ts')).to.deep.equal([]);
  });

  it('[CMCTY4] relationship records, member chat sentBy and the waiting revokeMembership', function () {
    expect(compile('relationships.ts')).to.deep.equal([]);
  });

  it('[CMCTY5] member chat sentBy: account, pseudonym or absent; counterparty identity and authorship error ids', function () {
    expect(compile('sentBy.ts')).to.deep.equal([]);
  });

  it('[CMCTY7] relationship reach: invite and accept features, turnReachOff params and result, reachId, reach error ids', function () {
    expect(compile('reach.ts')).to.deep.equal([]);
  });

  it('[AOFTY] acceptInvite: opts.pryv and opts.offer (the CmcOffer readOffer returned), the CmcAcceptInviteResult', function () {
    expect(compile('acceptOffer.ts')).to.deep.equal([]);
  });

  it('[CMCTY6] errorIds: the declared constants are exactly the runtime ones, with the same values, each in CmcErrorId', function () {
    const declFile = path.join(__dirname, '../src/index.d.ts');
    const program = ts.createProgram([declFile], { noEmit: true, strict: true, skipLibCheck: true, types: [] });
    const checker = program.getTypeChecker();
    const moduleSymbol = checker.getAmbientModules().find((s) => s.name === '"@pryv/cmc"');
    const exports = checker.getExportsOfModule(moduleSymbol);
    const errorIdsSymbol = exports.find((s) => s.name === 'errorIds');
    const declared = {};
    for (const prop of checker.getTypeOfSymbolAtLocation(errorIdsSymbol, errorIdsSymbol.valueDeclaration).getProperties()) {
      declared[prop.name] = checker.getTypeOfSymbolAtLocation(prop, prop.valueDeclaration).value;
    }
    const runtime = { ...require('../src').errorIds };
    expect(declared).to.deep.equal(runtime);
    const union = checker.getDeclaredTypeOfSymbol(exports.find((s) => s.name === 'CmcErrorId')).types.map((t) => t.value);
    const missing = Object.entries(runtime).filter(([, v]) => !union.includes(v)).map(([k]) => k);
    expect(missing).to.deep.equal([]);
  });
});
