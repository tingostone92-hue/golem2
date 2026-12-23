// The phone's side of the locked envelope. Keys are made here, cannot be exported, and stay in this browser.
const te = new TextEncoder(), td = new TextDecoder(), bytes = t => te.encode(t);
export const b64 = b => { const a = new Uint8Array(b); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), S = crypto.subtle, sha = t => S.digest('SHA-256', bytes(t));
const mac = async (code, ...p) => b64(await S.sign('HMAC', await S.importKey('raw', bytes('golem-pair|' + code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), bytes(p.join('|'))));
const seal = async (key, text, aad) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), b: b64(await S.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(aad) }, key, bytes(text))) }; };
const open = async (key, m, aad) => td.decode(await S.decrypt({ name: 'AES-GCM', iv: un64(m.iv), additionalData: bytes(aad) }, key, un64(m.b)));

// ---- storage on the phone ----
let dbp; const db = () => (dbp ||= new Promise((ok, no) => { const r = indexedDB.open('golem', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), o = t.objectStore('kv'); let out; const r = fn(o, v => { out = v; }); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error); }); };
const get = k => tx('readonly', o => o.get(k)), put = (k, v) => tx('readwrite', o => { o.put(v, k); });
let me = null;
export const device = () => me; export const load = async () => (me = await get('me') || null);
const next = () => tx('readwrite', (o, out) => { const r = o.get('n'); r.onsuccess = () => { const n = Math.max((r.result || 0) + 1, 1); o.put(n, 'n'); out(n); }; });
export async function wipe() { me = null; await tx('readwrite', o => { o.clear(); }); }
// Saved data is locked with the same key.
export const keep = async (name, v) => { if (me) await put('box-' + name, await seal(me.key, JSON.stringify(v), 'box|' + name)); };
export const recall = async (name, empty) => { try { const m = await get('box-' + name); return m ? JSON.parse(await open(me.key, m, 'box|' + name)) : empty; } catch { return empty; } };

// ---- pairing ----
const post = async (where, v, ms, signal) => {
  let r; const a = new AbortController(), t = setTimeout(() => a.abort(), ms), stop = () => a.abort(); signal?.addEventListener('abort', stop);
  try { r = await fetch(where, { method: 'POST', body: JSON.stringify(v), headers: { 'Content-Type': 'text/plain' }, signal: a.signal, cache: 'no-store' }); const d = await r.json(); return { status: r.status, d }; } catch { throw Object.assign(new Error('Your PC cannot be reached right now.'), { offline: true }); } finally { clearTimeout(t); signal?.removeEventListener('abort', stop); }
};
export const cleanCode = t => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
const WHY = { closed: 'That code is no longer valid. Make a new one on the PC.', wrong: 'That code is not right.', busy: 'Another phone is using that code. Make a new one on the PC.', denied: 'The PC said no.' };
export async function pair(code, name, oncheck, stopped) {
  const pairKeys = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']), pub = b64(await S.exportKey('raw', pairKeys.publicKey)), ask = { c: (await mac(code, 'id')).slice(0, 22), pub, name, mac: await mac(code, 'phone', pub, name) }; let shown = '', misses = 0;
  while (!stopped()) {
    let r; try { r = await post('/pair', ask, 15000); misses = 0; } catch (e) { if (++misses > 4) throw e; await new Promise(k => setTimeout(k, 1500)); continue; } const d = r.d; if (r.status === 503) throw new Error('Your PC cannot be reached right now. Is Golem open there?'); if (WHY[d.status]) throw new Error(WHY[d.status]); if (!['waiting', 'ok'].includes(d.status)) throw new Error('Golem did not answer as expected. Try again.');
    if (d.mac !== await mac(code, 'pc', d.pub, pub)) throw new Error('That answer did not come from your PC. Stop, and make a new code.'); if (shown && shown !== d.pub) throw new Error('The answer changed halfway. Make a new code.');
    if (!shown) { shown = d.pub; oncheck(String(new DataView(await sha([code, pub, d.pub].join('|'))).getUint32(0) % 1e6).padStart(6, '0')); }
    if (d.status === 'ok') {
      const theirs = await S.importKey('raw', un64(d.pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []), raw = await S.deriveBits({ name: 'ECDH', public: theirs }, pairKeys.privateKey, 256), key = await S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: await sha(code), info: bytes('golem phone v1') }, await S.importKey('raw', raw, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await wipe(); const row = { id: d.id, key, name, since: Date.now() }; await put('me', row); return (me = row);
    }
    await new Promise(k => setTimeout(k, 1500));
  }
  return null;
}
// ---- asking the PC ----
export async function ask(m, i = {}, { ms = 40000, signal } = {}) {
  const who = me; if (!who) throw new Error('This phone is not connected.');
  for (let go = 0; ; go++) {
    const n = await next(), { status, d } = await post('/m', { d: who.id, n, ...await seal(who.key, JSON.stringify({ m, i }), `up|${who.id}|${n}`) }, ms, signal);
    if (d.e === 'old' && go < 1) { await tx('readwrite', o => { const r = o.get('n'); r.onsuccess = () => o.put(Math.max(r.result || 0, Math.min(+d.n || 0, (r.result || 0) + 1e6)) + 1, 'n'); }); continue; } if (status === 503) throw Object.assign(new Error('Your PC is off or Golem is closed.'), { offline: true }); if (d.e === 'unknown') throw Object.assign(new Error('Your PC no longer knows this phone. Connect it again.'), { unknown: true }); if (!d.b) throw new Error('Golem did not accept that.');
    const v = JSON.parse(await open(who.key, d, `down|${who.id}|${n}`)); if (v.gone) throw Object.assign(new Error('This phone was disconnected on the PC.'), { gone: true }); if (v.error) throw new Error(v.error); return v.ok;
  }
}
