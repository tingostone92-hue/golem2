'use strict';
// A pretend phone for tests: it speaks the same sealed language as src/phone/link.js. The e2e test uses the real page.
const c = require('node:crypto'), C = require('../src/main/phone/seal.cjs');
class FakePhone {
  constructor(send) { this.send = send; this.n = 0; } // send(path, object) gives { s, b }
  start(code, name = 'Test phone') { this.e = c.createECDH('prime256v1'); this.code = code; this.pub = this.e.generateKeys('base64url'); this.ask = { c: C.pairId(code), pub: this.pub, name, mac: C.mac(code, 'phone', this.pub, name) }; }
  async knock() { const r = JSON.parse((await this.send('/pair', this.ask)).b); if (r.pub) { this.check = C.checkNumber(this.code, this.pub, r.pub); this.proven = r.mac === C.mac(this.code, 'pc', r.pub, this.pub); } if (r.status === 'ok') { this.id = r.id; this.key = Buffer.from(c.hkdfSync('sha256', this.e.computeSecret(Buffer.from(r.pub, 'base64url')), c.createHash('sha256').update(this.code).digest(), 'golem phone v1', 32)); } return r.status; }
  wrap(m, i = {}, n = ++this.n, id = this.id) { return { d: id, n, ...C.seal(this.key, JSON.stringify({ m, i }), `up|${id}|${n}`) }; }
  async raw(env) { const r = await this.send('/m', env); return { s: r.s, d: JSON.parse(r.b) }; }
  async full(m, i) { const env = this.wrap(m, i), { s, d } = await this.raw(env); if (!d.b) return { http: s, ...d }; return JSON.parse(C.open(this.key, d, `down|${this.id}|${env.n}`)); }
  async call(m, i) { const r = await this.full(m, i); if (!('ok' in r)) throw new Error(r.error || r.e || (r.gone ? 'gone' : 'bad')); return r.ok; }
}
module.exports = { FakePhone };
