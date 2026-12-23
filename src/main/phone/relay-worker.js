// Golem phone relay. Runs in the owner's own free Cloudflare account. It passes sealed messages between the phone and the
// PC and keeps nothing: no storage, no logs, no keys. The PC proves itself with a token; only its fingerprint is here.
import { DurableObject } from 'cloudflare:workers';
const PC = '__PC_FINGERPRINT__', MAX = 6_000_000;
const say = (text, status) => new Response(JSON.stringify({ e: text }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export default { fetch: (req, env) => env.ROOM.get(env.ROOM.idFromName('golem')).fetch(req) };
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.wait = new Map(); this.n = 0; this.seen = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(req) {
    const url = new URL(req.url), path = url.pathname;
    if (path === '/pc') {
      const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''), h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), hex = [...h].map(b => b.toString(16).padStart(2, '0')).join(''); if (hex !== PC || req.headers.get('Upgrade') !== 'websocket') return say('no', 403);
      for (const old of this.ctx.getWebSockets()) old.close(4000, 'A newer connection took over'); const pair = new WebSocketPair(); this.ctx.acceptWebSocket(pair[1]); return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (!['GET', 'POST'].includes(req.method) || path.length > 200 || +(req.headers.get('Content-Length') || 0) > MAX) return say('no', 400);
    const who = req.headers.get('CF-Connecting-IP') || '', minute = Math.floor(Date.now() / 60000), k = who + minute, times = (this.seen.get(k) || 0) + 1; if (this.seen.size > 2000) this.seen.clear(); this.seen.set(k, times); if (times > 300) return say('slow', 429);
    const pc = this.ctx.getWebSockets().find(s => s.readyState === 1); if (!pc) return say('offline', 503); const body = req.method === 'POST' ? await req.text() : ''; if (body.length > MAX) return say('no', 413);
    const id = ++this.n + '-' + crypto.randomUUID().slice(0, 8), answer = new Promise(done => { const timer = setTimeout(() => { this.wait.delete(id); done(null); }, 60000); this.wait.set(id, r => { clearTimeout(timer); this.wait.delete(id); done(r); }); }); pc.send(JSON.stringify({ id, m: req.method, p: path, b: body })); const r = await answer; if (!r) return say('offline', 503);
    return new Response(r.x ? Uint8Array.from(atob(r.b), ch => ch.charCodeAt(0)) : r.b, { status: r.s, headers: r.h });
  }
  webSocketMessage(ws, text) { let r; try { r = JSON.parse(text); } catch { return; } this.wait.get(r.id)?.(r); }
  webSocketClose(ws, code) { try { ws.close(code === 1006 ? 1000 : code); } catch { /* already closed */ } if (!this.ctx.getWebSockets().some(s => s !== ws && s.readyState === 1)) for (const done of [...this.wait.values()]) done(null); }
}
