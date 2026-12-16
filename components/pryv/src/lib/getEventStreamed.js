/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */
/* global fetch */

const buildSearchParams = require('./buildSearchParams');
const { withRequestSignal, describeRequest } = require('./requestSignal');
const PryvError = require('./PryvError');
const ERRORS = require('./errorIds');

module.exports = getEventStreamed;

async function getEventStreamed (conn, queryParam, parser, requestOptions) {
  /**
   * Holds Parser's settings
   */
  const parserSettings = {
    ondata: null,
    onend: null,
    encoding: 'utf8'
  };

  /**
   * Mock Response
   */
  const fakeRes = {
    setEncoding: function (encoding) {
      parserSettings.encoding = encoding;
    }, // will receive 'data' and 'end' callbacks
    on: function (key, f) {
      parserSettings['on' + key] = f;
    }
  };

  /**
   * Holds results from the parser
   */
  /** @type {(Error & { rawResponse?: string }) | undefined} */
  let errResult;
  let bodyObjectResult;
  /**
   *
   */
  parser(fakeRes, function (err, bodyObject) {
    errResult = err;
    bodyObjectResult = bodyObject;
  });

  // ------------   fetch ------------------- //
  const url = new URL(conn.endpoint + 'events');
  url.search = buildSearchParams(queryParam);
  // the connection's auth headers (a SignedConnection adds its DPoP proof);
  // the proof's URL is the request URL without its query
  const fetchParams = {
    method: 'GET',
    headers: { ...(await conn._authHeaders('GET', conn.endpoint + 'events')), Accept: 'application/json' }
  };
  if (!fetchParams.headers.Authorization) delete fetchParams.headers.Authorization;

  // the signal covers the response headers and the whole body stream
  const response = await withRequestSignal(requestOptions, describeRequest('GET', url), async (signal) => {
    const res = await fetch(url, { ...fetchParams, signal });
    if (res.status === 421) {
      // a core that does not hold the account: its answer is no event stream
      // (see Connection's wrong-core handling); not followed
      const body = await res.clone().json().catch(() => null);
      if (body?.error?.id === ERRORS.WRONG_CORE) throw PryvError.fromApiResponse(res, body);
    }
    const reader = res.body.getReader();
    // one decoder for the whole stream: a multi-byte character split between
    // two chunks is decoded once both halves arrived
    const decoder = new TextDecoder(parserSettings.encoding);
    while (true) {
      const { done, value } = await reader.read();
      parserSettings.ondata(done ? decoder.decode() : decoder.decode(value, { stream: true }));
      if (done) { parserSettings.onend(); break; }
    }
    return res;
  });

  if (errResult) {
    throw new Error(errResult?.message + ' ' + errResult?.rawResponse);
  }

  // We're done!
  const result = {
    text: fakeRes.text, // from the parser
    body: bodyObjectResult, // from the parser
    statusCode: response.status,
    headers: {}
  };
  // add headers to result
  // @ts-ignore - Headers.entries() exists in modern environments
  for (const pair of response.headers.entries()) {
    result.headers[pair[0]] = pair[1];
  }

  return result;
}
