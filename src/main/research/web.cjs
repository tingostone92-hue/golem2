'use strict';
// Reads public web pages for Golem. No cookies, no sign-ins, no private network, robots.txt respected, one page a second
// per site. A page that wants a login, a payment or a "prove you are human" check is reported as closed, not worked around.
const https = require('node:https'), http = require('node:http'), dns = require('node:dns'), net = require('node:net'), zlib = require('node:zlib');
const { sleep, sha256 } = require('../core/util.cjs');
const AGENT = 'Mozilla/5.0 (compatible; GolemDesktop/3.0; personal assistant)', MAX = 6_000_000;
const block = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) block.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 127], ['64:ff9b::', 96], ['100::', 64], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) block.addSubnet(a, n, 'ipv6');
function isPrivate(ip) { const v = net.isIP(ip); if (!v) return true; const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (m) return block.check(m[1], 'ipv4'); if (v === 6 && /^::ffff:/i.test(ip)) return true; return block.check(ip, v === 6 ? 'ipv6' : 'ipv4'); }
class WebError extends Error { constructor(m, code) { super(m); this.name = 'WebError'; this.code = code; } }
function cleanUrl(raw) {
  let u; try { u = new URL(String(raw).trim()); } catch { throw new WebError('That is not a web address.', 'address'); }
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) throw new WebError('Golem only opens normal web pages.', 'address');
  const host = u.hostname.replace(/^\[|\]$/g, ''); if ((net.isIP(host) && isPrivate(host)) || !/[.:]/.test(host) || /(^|\.)(localhost|local|internal|lan|home|corp|arpa|test|invalid)$/i.test(host)) throw new WebError('Golem does not open addresses on your own network.', 'private');
  u.hash = ''; return u;
}
// The address is checked at the moment of connecting, so a name cannot switch to a private one in between.
const lookup = (host, opts, cb) => dns.lookup(host, { ...opts, all: true }, (e, list) => { if (e) { cb(e); return; } const ok = list.filter(a => !isPrivate(a.address)); if (!ok.length) { cb(new WebError('Golem does not open addresses on your own network.', 'private')); return; } if (opts.all) cb(null, ok); else cb(null, ok[0].address, ok[0].family); });
function get(url, { signal: stop } = {}) {
  const signal = stop ? AbortSignal.any([stop, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000); // a site that drips bytes forever is given up on
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).get(url, { lookup, signal, timeout: 15000, headers: { 'User-Agent': AGENT, Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,text/plain;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', 'Accept-Encoding': 'gzip, br, deflate' } }, res => {
      const enc = res.headers['content-encoding'], un = { gzip: zlib.createGunzip, br: zlib.createBrotliDecompress, deflate: zlib.createInflate }[enc]?.(), body = un ? res.pipe(un) : res, parts = []; let n = 0; const fail = e => { req.destroy(); reject(e); };
      body.on('data', d => { n += d.length; if (n > MAX) fail(new WebError('That page is too large.', 'large')); else parts.push(d); }); body.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) })); body.on('error', fail); res.on('error', fail);
    });
    req.on('timeout', () => req.destroy(new WebError('That site did not answer.', 'timeout'))); req.on('error', reject);
  });
}
// * stands for anything and a final $ for the end. Plain text steps, so an odd rule cannot make this slow.
function hits(rule, path) { const end = rule.endsWith('$'), parts = (end ? rule.slice(0, -1) : rule).split('*'); if (!path.startsWith(parts[0])) return false; let at = parts[0].length; const last = end && parts.length > 1 ? parts.pop() : null; for (const p of parts.slice(1)) { const i = path.indexOf(p, at); if (i < 0) return false; at = i + p.length; } return last !== null ? path.length - last.length >= at && path.endsWith(last) : !end || at === path.length; }
// Longest matching rule wins, as in the robots.txt standard.
function robotsAllow(text, path) {
  const groups = []; let g = null, open = false;
  for (const line of text.split(/\r?\n/)) { const m = /^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*(#.*)?$/i.exec(line); if (!m) continue; const k = m[1].toLowerCase(), v = m[2]; if (k === 'user-agent') { if (!open) groups.push(g = { agents: [], rules: [] }); g.agents.push(v.toLowerCase()); open = true; } else { open = false; if (g && v) g.rules.push([k === 'allow', v]); } }
  const mine = groups.filter(x => x.agents.some(a => a && a !== '*' && 'golemdesktop'.includes(a))), use = mine.length ? mine : groups.filter(x => x.agents.includes('*')); let best = [true, -1];
  for (const [allow, rule] of use.flatMap(x => x.rules)) { if (hits(rule, path) && (rule.length > best[1] || (rule.length === best[1] && allow))) best = [allow, rule.length]; }
  return best[0];
}
class Web {
  constructor({ transport = get, gap = 1000 } = {}) { this.transport = transport; this.gap = gap; this.robots = new Map(); this.next = new Map(); this.cache = new Map(); }
  async polite(host, signal) { const now = Date.now(), at = Math.max(now, this.next.get(host) || 0); this.next.set(host, at + this.gap); if (at > now) await sleep(at - now, signal); }
  async allowed(url, signal) {
    let row = this.robots.get(url.origin);
    if (!row || Date.now() - row.t > 3600e3) { let text = ''; try { let at = new URL('/robots.txt', url); for (let i = 0; i < 4; i++) { const r = await this.transport(at, { signal }); if (r.status >= 300 && r.status < 400 && r.headers.location) { at = cleanUrl(new URL(r.headers.location, at)); continue; } if (r.status === 200) text = r.body.toString('utf8').slice(0, 500_000); else if (r.status >= 500) text = 'User-agent: *\nDisallow: /'; break; } } catch (e) { if (signal?.aborted) throw e; } row = { t: Date.now(), text }; this.robots.set(url.origin, row); }
    return robotsAllow(row.text, url.pathname + url.search);
  }
  // Follows redirects itself so that every hop is checked.
  async page(raw, { signal } = {}) {
    let url = cleanUrl(raw); const key = url.href, hit = this.cache.get(key); if (hit && Date.now() - hit.t < 900e3) return hit.v;
    for (let i = 0; i < 6; i++) {
      if (!await this.allowed(url, signal)) throw new WebError(`${url.hostname} asks programs not to read this page.`, 'robots');
      await this.polite(url.hostname, signal); let r; try { r = await this.transport(url, { signal }); } catch (e) { if (signal?.aborted || e instanceof WebError) throw e; throw new WebError(`${url.hostname} could not be reached.`, 'down'); }
      if (r.status >= 300 && r.status < 400 && r.headers.location) { url = cleanUrl(new URL(r.headers.location, url)); continue; }
      if ([401, 402, 403, 407, 429, 451].includes(r.status)) throw new WebError(`${url.hostname} does not let Golem read this page (${r.status}).`, 'closed'); if (r.status === 404 || r.status === 410) throw new WebError('That page does not exist.', 'gone'); if (r.status !== 200) throw new WebError(`${url.hostname} answered with an error (${r.status}).`, 'down');
      const v = { url: url.href, type: String(r.headers['content-type'] || 'text/html').split(';')[0].trim().toLowerCase(), charset: /charset=["']?([\w-]+)/i.exec(r.headers['content-type'] || '')?.[1] || '', body: r.body }; this.cache.set(key, { t: Date.now(), v }); if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value); return v;
    }
    throw new WebError('That page keeps sending Golem somewhere else.', 'loop');
  }
}
module.exports = { Web, WebError, cleanUrl, isPrivate, lookup, robotsAllow, key: u => sha256(u).slice(0, 16) };
