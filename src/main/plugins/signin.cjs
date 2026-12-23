'use strict';
// Signing in to a plugin, following the MCP rules: the service's own page in the owner's own browser, PKCE, and a one-time
// address on this PC. Golem registers itself with the service first; tokens and app numbers stay in the vault.
const http = require('node:http'), crypto = require('node:crypto'), problem = (m, code) => Object.assign(new Error(m), { code });
const PAGE = (title, text) => `<!doctype html><meta charset="utf-8"><title>Golem</title><body style="font:16px system-ui;background:#1f1e1c;color:#eee;display:grid;place-items:center;height:95vh"><main style="text-align:center"><h1 style="font-weight:500">${title}</h1><p>${text}</p></main>`;
// Everything about one sign-in lives in one sealed vault entry.
class Session {
  constructor({ vault, name, label, onSaved = () => {} }) { this.vault = vault; this.name = name; this.label = label; this.onSaved = onSaved; this.redirectUrl = 'http://127.0.0.1/done'; this.visit = null; this.sdkLogger = {}; try { this.data = JSON.parse(vault.get(name) || '{}'); } catch { this.data = {}; } }
  save() { this.vault.set(this.name, JSON.stringify(this.data), { label: this.label }); this.onSaved(); }
  get clientMetadata() { return { client_name: 'Golem', redirect_uris: [this.redirectUrl], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', application_type: 'native' }; }
  state() { return this.stateValue; }
  clientInformation(ctx) { const c = this.data.client; return c && (!ctx?.issuer || !c.issuer || c.issuer === ctx.issuer) ? c.info : undefined; }
  saveClientInformation(info, ctx) { this.data.client = { issuer: ctx?.issuer || '', info }; this.save(); }
  tokens(ctx) { const t = this.data.tokens; return t && (!ctx?.issuer || !t.issuer || t.issuer === ctx.issuer) ? t.set : undefined; }
  saveTokens(set, ctx) { const old = this.data.tokens?.set; this.data.tokens = { issuer: ctx?.issuer || '', set: { ...(old?.refresh_token && !set.refresh_token ? { refresh_token: old.refresh_token } : {}), ...set } }; this.save(); }
  saveCodeVerifier(v) { this.verifier = v; }
  codeVerifier() { if (!this.verifier) throw problem('Start the sign-in again.', 'signin'); return this.verifier; }
  saveDiscoveryState(d) { this.data.found = d; }
  discoveryState() { return this.data.found; }
  invalidateCredentials(what) { if (what === 'all' || what === 'client') delete this.data.client; if (what === 'all' || what === 'tokens') delete this.data.tokens; if (what === 'all' || what === 'discovery') delete this.data.found; if (what === 'verifier' || what === 'all') this.verifier = ''; this.save(); }
  // Outside a sign-in the owner started, no page is ever opened.
  redirectToAuthorization(url) { if (!this.visit) throw problem('Sign in to this plugin again.', 'signin'); if (url.protocol !== 'https:' && !this.local) throw problem('That sign-in page is not safe, so Golem did not open it.', 'signin'); this.visit(url); }
}
// Waits for the browser to come back. Returns the answer's own parameters.
async function doorway(session, { openLink, minutes = 5 }) {
  let done, stop; const got = new Promise((ok, no) => { done = ok; stop = no; }); got.catch(() => {}); session.stateValue = crypto.randomBytes(24).toString('base64url');
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1'), say = (code, a, b) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }); res.end(PAGE(a, b)); };
    if (u.pathname !== '/done' || u.searchParams.get('state') !== session.stateValue) return say(404, 'Nothing here', 'You can close this tab.');
    if (u.searchParams.get('error')) { say(200, 'Not connected', 'You can close this tab and go back to Golem.'); return stop(problem('The service said no, or you pressed Cancel.', 'denied')); }
    say(200, 'Almost done', 'You can close this tab and go back to Golem.'); return done(u.searchParams);
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); }); session.redirectUrl = `http://127.0.0.1:${server.address().port}/done`;
  const timer = setTimeout(() => stop(problem('The sign-in took too long. Try again.', 'timeout')), minutes * 60e3); session.visit = url => { openLink(url.href); };
  return { got, stop, close() { clearTimeout(timer); server.close(); session.visit = null; session.stateValue = ''; } };
}
module.exports = { Session, doorway, problem };
