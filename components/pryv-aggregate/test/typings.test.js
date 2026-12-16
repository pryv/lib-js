/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global describe, it, expect */

const path = require('path');
const ts = require('typescript');

/**
 * [AGGT] The declarations compile as an app uses them: the fixture under
 * `typings/` is compiled (strict) against `src/index.d.ts` and `pryv`'s.
 */
describe('[AGGT] typings', function () {
  this.timeout(60000);

  function compile (fixture) {
    const file = path.join(__dirname, 'typings', fixture);
    const program = ts.createProgram([
      path.join(__dirname, '../../pryv/src/index.d.ts'),
      path.join(__dirname, '../src/index.d.ts'),
      file
    ], {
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
      .filter((d) => d.file != null && path.resolve(d.file.fileName) !== path.join(__dirname, '../../pryv/src/index.d.ts'))
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  }

  it('[AGGT1] sources, getEvents (object and function params, cursor), iterator, getStreams, error kinds', function () {
    expect(compile('aggregate.ts')).to.deep.equal([]);
  });
});
