'use strict';
// Athena (the owner calls it Nana) is the owner's own screen assistant, a separate app. It keeps a small file with how often it
// used each AI. Golem reads only that file: never Athena's settings, which hold its keys, and never anything about what was asked.
const fs = require('node:fs'), path = require('node:path');
const { localDate, addDays } = require('../core/util.cjs');
const ENGINES = { gemini: 'Gemini', 'gemini-live': 'Gemini Live (voice)', claude: 'Claude', openai: 'OpenAI', local: 'This computer' }, MAX = 1e6;
const whole = v => Number.isFinite(v) && v > 0 ? Math.round(v) : 0, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const fileIn = appData => appData ? path.join(appData, 'Athena', 'usage.json') : '';
function readAthena(file, now) {
  if (!file) return { found: false }; let days; try { if (fs.statSync(file).size > MAX) return { found: true, error: 'Athena\'s usage file is too big to read.' }; days = obj(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch (e) { return e.code === 'ENOENT' || e.code === 'ENOTDIR' ? { found: false } : { found: true, error: 'Golem could not read Athena\'s usage right now.' }; }
  const today = localDate(now), list = Array.from({ length: 30 }, (_, i) => { const day = localDate(addDays(now, i - 29)), d = obj(days[day]); return { day, asked: whole(d.requests), free: whole(d.free), ai: obj(d.ai) }; }), engines = {};
  for (const d of list) for (const [id, name] of Object.entries(ENGINES)) { const e = obj(d.ai[id]), n = whole(e.calls); if (!n) continue; const r = engines[id] ||= { id, name, today: 0, month: 0, tokens: 0 }; r.month += n; r.tokens += whole(e.input) + whole(e.output); if (d.day === today) r.today += n; }
  const sum = (l, k) => l.reduce((n, d) => n + d[k], 0);
  return { found: true, error: '', today: { asked: sum(list.slice(-1), 'asked'), free: sum(list.slice(-1), 'free') }, month: { asked: sum(list, 'asked'), free: sum(list, 'free') }, engines: Object.values(engines).sort((a, b) => b.month - a.month), days: list.map(d => ({ day: d.day, requests: Object.keys(ENGINES).reduce((n, id) => n + whole(obj(d.ai[id]).calls), 0) })) };
}
module.exports = { readAthena, fileIn };
