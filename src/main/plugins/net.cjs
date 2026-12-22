'use strict';
// The only way plugins reach the internet: https, never an address on your own network (checked at the moment of
// connecting), a size limit, and redirects handed back so the caller decides.
const https = require('node:https'), http = require('node:http'), { Readable } = require('node:stream'), { cleanUrl, lookup } = require('../research/web.cjs');
const MAX = 12_000_000;
const pluginUrl = raw => { const u = cleanUrl(raw); if (u.protocol !== 'https:') throw new Error('A plugin address starts with https://'); return u; };
// pretend: the address of a service on this PC, automated tests only.
const makeFetch = (pretend = '', max = MAX) => async (input, init = {}) => {
  const raw = String(input?.url || input), local = !!pretend && raw.startsWith(pretend + '/'), url = local ? new URL(raw) : pluginUrl(raw), headers = Object.fromEntries(new Headers(init.headers || {}));
  let body = init.body ?? null; if (body instanceof URLSearchParams) { headers['content-type'] ??= 'application/x-www-form-urlencoded'; body = body.toString(); }
  if (body !== null && typeof body !== 'string' && !(body instanceof Uint8Array)) throw new TypeError('Unsupported request body'); if (body !== null) headers['content-length'] = String(Buffer.byteLength(body));
  headers['user-agent'] ??= 'Golem/3'; headers['accept-encoding'] = 'identity';
  return new Promise((resolve, reject) => {
    const req = (local ? http : https).request(url, { method: init.method || 'GET', headers, signal: init.signal || undefined, ...(local ? {} : { lookup }) }, res => {
      const h = new Headers(); for (let i = 0; i < res.rawHeaders.length; i += 2) try { h.append(res.rawHeaders[i], res.rawHeaders[i + 1]); } catch { /* a header no browser would accept */ }
      const empty = [101, 204, 205, 304].includes(res.statusCode); if (empty) res.resume(); let n = 0; res.on('data', d => { n += d.length; if (n > max) res.destroy(new Error('That plugin sent far too much.')); }); res.pause();
      const answer = new Response(empty ? null : Readable.toWeb(res), { status: Math.min(Math.max(res.statusCode, 200), 599), headers: h }); Object.defineProperty(answer, 'url', { value: url.href }); resolve(answer);
    });
    req.on('error', e => reject(init.signal?.aborted ? init.signal.reason : e)); if (body !== null) req.write(body); req.end();
  });
};
module.exports = { makeFetch, pluginUrl };
