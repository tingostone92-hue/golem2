'use strict';
// Removes anything that looks like a credential before text reaches a log, an error message or the activity feed.
const PATTERNS = [
  [/AIza[0-9A-Za-z_-]{20,}/g, '[api key]'],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, '[api key]'],
  [/\b(?:sm|am|gsk|tvly|xai|ste|hf|glpat|xox[abpr])[_-][A-Za-z0-9_-]{16,}/g, '[api key]'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|A[KS]IA[A-Z0-9]{16})\b/g, '[api key]'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[private key]'],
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
// Stricter, for text that leaves this PC to be kept somewhere: also passwords in a sentence, and codes for signing in.
const scrub = value => redact(value).replace(/\b(pass(?:word|code|phrase)|kennwort|passwort|pin)(\s+(?:is|was|to|now|will be|ist)(?:\s+(?:now|to))?\s*:?\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1$2[hidden]').replace(/\b(codes?|otp|2fa|mfa|verification|verify|sign[- ]?in|log[- ]?in|security number|pin)\b([^\n]{0,40}?)\b(?:[A-Z]-)?(\d{3}[ -]?\d{3}|\d{4,8})\b/gi, '$1$2[code]').replace(/\b(?:[A-Z]-)?(\d{3}[ -]?\d{3}|\d{4,8})(\b[^\n]{0,30}?\b(?:verification|security|sign[- ]?in|log[- ]?in|one[- ]time)?\s*code\b)/gi, '[code]$2');
const SECRET_KEYS = /^(pass(word|code)?|pin|secret|token|key|api_?key|client_?secret|refresh_?token|access_?token|authorization|cookie)$/i;
function redactObject(v, depth = 0) {
  if (depth > 6) return '[…]';
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.slice(0, 50).map(x => redactObject(x, depth + 1));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '[hidden]' : redactObject(x, depth + 1)]));
  return v;
}
module.exports = { redact, scrub, redactObject };
