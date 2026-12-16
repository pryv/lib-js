/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */

/**
 * The home core of an account on a multi-core platform whose API is
 * path-style (`service.api` = `https://<core>/{username}/`).
 *
 * On such a platform the template of the service info names one core (the one
 * that served it, or a load balancer), while each account lives on one core:
 * a `/{username}/` request sent elsewhere is answered `421` `wrong-core` with
 * the home core's url in `coreUrl` (no redirect, by design). The platform's
 * register answers `GET <register>cores?username=<u>` with `{ core: { url } }`:
 * the home core's url on a multi-core platform, the account's endpoint itself
 * on a single core.
 *
 * Platforms whose template places the username in the host name
 * (`https://{username}.<domain>/`) reach the home core through DNS: nothing
 * here applies to them.
 */

/**
 * Whether the API template places the username in the path, not the host.
 * @param {string} apiTemplate - `service.api`
 * @returns {boolean}
 */
function isPathStyle (apiTemplate) {
  if (typeof apiTemplate !== 'string') return false;
  const hostname = apiTemplate.split('/')[2] || '';
  return !hostname.includes('{username}') && apiTemplate.includes('{username}');
}

/**
 * `value` as a URL when it is an absolute http(s) URL with no credentials,
 * query nor fragment; else null. Anything else (a relative path, another
 * scheme, `user:pass@`) is never followed.
 * @param {unknown} value
 * @returns {URL|null}
 */
function httpUrl (value) {
  if (typeof value !== 'string' || value === '') return null;
  let u;
  try {
    u = new URL(value);
  } catch (e) {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username !== '' || u.password !== '' || u.search !== '' || u.hash !== '') return null;
  if (u.hostname === '') return null;
  return u;
}

/**
 * `origin + path` of a URL, without trailing slashes, for comparisons.
 * @param {URL} u
 * @returns {string}
 */
function location (u) {
  return u.origin + u.pathname.replace(/\/+$/, '');
}

/**
 * Whether `coreUrl` keeps the template's protection: under an `https:`
 * template only an `https:` core is accepted (never a downgrade to clear
 * text); under an `http:` template (a LAN, tests) either scheme.
 * @param {string} apiTemplate
 * @param {URL|null} coreUrl
 * @returns {boolean}
 */
function keepsScheme (apiTemplate, coreUrl) {
  if (coreUrl == null) return false;
  return !/^https:/i.test(apiTemplate) || coreUrl.protocol === 'https:';
}

/**
 * Whether two URLs name the same place (scheme, host, port, path; trailing
 * slashes and letter case of the host ignored).
 * @param {URL|null} a
 * @param {URL|null} b
 * @returns {boolean}
 */
function sameLocation (a, b) {
  return a != null && b != null && location(a) === location(b);
}

/**
 * The template's part before `{username}` (the core it names), as a URL.
 * @param {string} apiTemplate
 * @returns {URL|null}
 */
function templateBase (apiTemplate) {
  return httpUrl(apiTemplate.slice(0, apiTemplate.indexOf('{username}')));
}

/**
 * The token-less API endpoint of `username` on the core at `coreUrl`: the
 * template's part from `{username}` on, after the core's url.
 * @param {string} apiTemplate - a path-style `service.api`
 * @param {URL} coreUrl
 * @param {string} username - already checked by `Service.buildAPIEndpoint`
 * @returns {string}
 */
function endpointOn (apiTemplate, coreUrl, username) {
  const rest = apiTemplate.slice(apiTemplate.indexOf('{username}')).replace('{username}', username);
  return location(coreUrl) + '/' + rest;
}

/**
 * Read a register's `/cores?username=` answer: the url of the account's home
 * core when it is ANOTHER core than the template's, else null (the template
 * is right). A single core answers the account's own endpoint (its last path
 * segment is the username): the template stays, whatever the server built.
 * (A multi-core core whose own url ends with a segment equal to the username
 * is taken for that form: the template is used, and a 421 answer from it is
 * then retried on the core the register confirms, at the cost of one request.)
 * @param {string} apiTemplate - a path-style `service.api`
 * @param {string} username
 * @param {unknown} answeredUrl - `body.core.url` of the answer
 * @returns {URL|null}
 */
function otherHomeCore (apiTemplate, username, answeredUrl) {
  const u = httpUrl(answeredUrl);
  if (u == null) return null;
  const segments = u.pathname.split('/').filter((s) => s !== '');
  if (segments.length > 0 && segments[segments.length - 1].toLowerCase() === username.toLowerCase()) return null;
  if (sameLocation(u, templateBase(apiTemplate))) return null;
  return u;
}

module.exports = { isPathStyle, httpUrl, keepsScheme, sameLocation, endpointOn, otherHomeCore };
