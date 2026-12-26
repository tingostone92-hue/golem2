'use strict';
// The two ways a phone can reach this PC. Both hand every request to the same handler and neither can read what is inside.
const https = require('node:https'), os = require('node:os'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const MAX = 6_000_000, API = 'https://api.cloudflare.com/client/v4';
const isHome = a => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a);
const addresses = () => Object.entries(os.networkInterfaces()).flatMap(([name, l]) => (l || []).filter(a => a.family === 'IPv4' && !a.internal && isHome(a.address)).map(a => ({ name, address: a.address }))).filter(a => !/vEthernet|VirtualBox|VMware|docker|WSL/i.test(a.name));
class Wifi {
  constructor({ handler, vault, onState = () => {} }) { Object.assign(this, { handler, vault, onState }); this.server = null; }
  async start({ port = 47110, host } = {}) {
    await this.stop(); const at = host || addresses()[0]?.address; if (!at) throw new Error('This PC is not on a home network right now.'); let pem; try { pem = JSON.parse(this.vault.get('phone-cert')); } catch { pem = null; }
    if (!pem || pem.at !== at || pem.until < Date.now() + 7 * 864e5) { const until = Date.now() + 360 * 864e5, r = await require('selfsigned').generate([{ name: 'commonName', value: 'Golem on this PC' }], { keyType: 'ec', algorithm: 'sha256', notAfterDate: new Date(until), extensions: [{ name: 'basicConstraints', cA: false, critical: true }, { name: 'subjectAltName', altNames: [{ type: 7, ip: at }] }, { name: 'extKeyUsage', serverAuth: true }] }); pem = { at, until, key: r.private, cert: r.cert }; this.vault.set('phone-cert', JSON.stringify(pem), { label: 'Phone link certificate' }); }
    const server = https.createServer({ key: pem.key, cert: pem.cert, minVersion: 'TLSv1.2' }, (req, res) => { let n = 0; const parts = []; req.on('data', d => { n += d.length; if (n > MAX) { res.writeHead(413); res.end(); req.destroy(); } else parts.push(d); }); req.on('end', async () => { const r = await this.handler(req.method, new URL(req.url, 'https://x').pathname, Buffer.concat(parts).toString('utf8')); if (!res.destroyed) { res.writeHead(r.s, r.h); res.end(r.b); } }); }); server.requestTimeout = 60000; server.maxConnections = 40;
    await new Promise((ok, no) => { server.once('error', e => no(new Error(e.code === 'EADDRINUSE' ? 'Another program uses the phone port.' : 'Windows did not let Golem open the phone link.'))); server.listen(port, at, ok); }); this.server = server; this.url = `https://${at}:${server.address().port}`; this.onState(); return this.url;
  }
  async stop() { if (!this.server) return; const s = this.server; this.server = null; this.url = ''; s.closeAllConnections(); await new Promise(r => s.close(r)); }
  state() { return { on: !!this.server, url: this.url || '' }; }
}
class Relay {
  constructor({ handler, onState = () => {}, Socket = globalThis.WebSocket }) { Object.assign(this, { handler, onState, Socket }); this.ws = null; this.wanted = null; this.tries = 0; this.live = false; this.error = ''; }
  start({ url, token }) { this.stop(); this.wanted = { url, token }; this.connect(); }
  connect() {
    if (!this.wanted) return; const me = this.wanted, ws = this.ws = new this.Socket(me.url.replace(/^http/, 'ws') + '/pc', { headers: { Authorization: 'Bearer ' + me.token } }); let alive = Date.now(), beat = null;
    ws.onopen = () => { this.live = true; this.tries = 0; this.error = ''; alive = Date.now(); this.onState(); beat = setInterval(() => { if (Date.now() - alive > 75000) { ws.close(); done(); } else ws.send('ping'); }, 30000); beat.unref?.(); };
    ws.onmessage = async e => { alive = Date.now(); if (e.data === 'pong' || typeof e.data !== 'string') return; let q; try { q = JSON.parse(e.data); } catch { return; } const r = await this.handler(q.m, q.p, q.b), bin = Buffer.isBuffer(r.b); if (ws.readyState === 1) ws.send(JSON.stringify({ id: q.id, s: r.s, h: r.h, b: bin ? r.b.toString('base64') : r.b, x: bin })); };
    let over = false; const done = () => { if (over) return; over = true; clearInterval(beat); if (this.ws !== ws) return; this.live = false; if (this.tries > 2) this.error = 'The relay does not answer. Golem keeps trying.'; this.onState(); if (this.wanted === me) { this.timer = setTimeout(() => this.connect(), Math.min(60000, 1000 * 2 ** this.tries++)); this.timer.unref?.(); } }; ws.onclose = done; ws.onerror = done;
  }
  stop() { this.wanted = null; clearTimeout(this.timer); const ws = this.ws; this.ws = null; this.live = false; this.error = ''; try { ws?.close(); } catch { /* not open yet */ } }
  state() { return { on: !!this.wanted, live: this.live, url: this.wanted?.url || '', error: this.error }; }
}
// Puts the relay into the owner's own Cloudflare account. The Cloudflare token is used here once and never stored.
async function cloudflare(token, fetcher = fetch) {
  const api = async (p, init = {}) => { let r, d; try { r = await fetcher(API + p, { ...init, redirect: 'error', signal: AbortSignal.timeout(30000), headers: { Authorization: 'Bearer ' + token, ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}) } }); d = await r.json(); } catch { throw new Error('Cloudflare could not be reached.'); } if (!r.ok || !d.success) throw Object.assign(new Error(r.status === 401 || r.status === 403 ? 'Cloudflare refused that token. Use the "Edit Cloudflare Workers" template.' : 'Cloudflare said: ' + String(d.errors?.[0]?.message || r.status).slice(0, 200)), { status: r.status }); return d.result; };
  const acc = (await api('/accounts'))[0]?.id; if (!acc) throw new Error('That token cannot see a Cloudflare account.'); return { api, base: `/accounts/${acc}/workers` };
}
// Puts one small program with one lasting room into the account. bindings: what else it gets, such as keys, which Cloudflare then never shows again.
async function upload(token, { name, first, code, room, bindings = [] }, fetcher) {
  const { api, base } = await cloudflare(token, fetcher); let sub; try { sub = (await api(base + '/subdomain')).subdomain; } catch (e) { if (e.status !== 404) throw e; } if (!sub) sub = (await api(base + '/subdomain', { method: 'PUT', body: JSON.stringify({ subdomain: 'g' + crypto.randomBytes(5).toString('hex') }) })).subdomain;
  const form = new FormData(); form.append('metadata', new Blob([JSON.stringify({ main_module: 'relay.js', compatibility_date: '2026-06-01', bindings: [{ type: 'durable_object_namespace', name: room.toUpperCase(), class_name: room }, ...bindings], ...(first ? { migrations: { new_tag: 'v1', steps: [{ new_sqlite_classes: [room] }] } } : {}) })], { type: 'application/json' })); form.append('relay.js', new Blob([code], { type: 'application/javascript+module' }), 'relay.js');
  await api(`${base}/scripts/${name}`, { method: 'PUT', body: form }); await api(`${base}/scripts/${name}/subdomain`, { method: 'POST', body: JSON.stringify({ enabled: true, previews_enabled: false }) }); return `https://${name}.${sub}.workers.dev`;
}
async function deploy(token, old = {}, fetcher) {
  const name = old.name || 'golem-' + crypto.randomBytes(5).toString('hex'), pc = crypto.randomBytes(32).toString('base64url'), code = fs.readFileSync(path.join(__dirname, 'relay-worker.js'), 'utf8').replace('__PC_FINGERPRINT__', crypto.createHash('sha256').update(pc).digest('hex'));
  return { name, token: pc, url: await upload(token, { name, first: !old.name, code, room: 'Room' }, fetcher) };
}
async function undeploy(token, name, fetcher) { const { api, base } = await cloudflare(token, fetcher); await api(`${base}/scripts/${name}?force=true`, { method: 'DELETE' }); }
module.exports = { Wifi, Relay, upload, deploy, undeploy, addresses };
