'use strict';
// Removes anything that looks like a credential before text reaches a log, an error message or the activity feed.
const PATTERNS = [
  [/AIza[0-9A-Za-z_-]{20,}/g, '[api key]'],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, '[api key]'],
  [/\bGOCSPX-[A-Za-z0-9_-]{10,}/g, '[client secret]'],
  [/\bya29\.[A-Za-z0-9_.-]{10,}/g, '[access token]'],
  [/\b1\/\/[A-Za-z0-9_-]{20,}/g, '[refresh token]'],
  [/\b\d{3,6}~[A-Za-z0-9]{20,}/g, '[canvas token]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g, '[token]'],
  [/(feeds\/calendars\/)[^\s"'<>]+/g, '$1[private feed]'],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [token]'],
  [/([?&](?:key|api_key|token|access_token|code|client_secret|refresh_token)=)[^&\s"']+/gi, '$1[hidden]'],
  [/("?(?:password|passcode|pin|secret|api_?key|access_token|refresh_token|authorization)"?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}]+)/gi, '$1[hidden]']
];
const redact = value => PATTERNS.reduce((t, [re, to]) => t.replace(re, to), String(value ?? ''));
const SECRET_KEYS = /^(pass(word|code)?|pin|secret|token|key|api_?key|client_?secret|refresh_?token|access_?token|authorization|cookie)$/i;
function redactObject(v, depth = 0) {
  if (depth > 6) return '[…]';
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.slice(0, 50).map(x => redactObject(x, depth + 1));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '[hidden]' : redactObject(x, depth + 1)]));
  return v;
}
module.exports = { redact, redactObject };
