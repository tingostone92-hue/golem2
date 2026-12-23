'use strict';
// What each service gives away for free. Google does not publish its numbers any more, so the ones for Gemini come from
// other sites (checked December 2026) and count as "about", until Google itself names the number when it says no.
const FREE = {
  gemini: { 'gemini-4-hydrogen': 20, 'gemini-3.8-flash': 20, 'gemini-3.6-flash': 20, 'gemini-3.5-flash-lite': 500 },
  groq: { '*': 100 } // from Groq's own page. Each answer also says the real number.
};
const MAIL = { day: 100, month: 3000 }, BRAVE = 1000, OPENROUTER = 50;
const PREPAID = new Set(['anthropic', 'openai', 'xai', 'deepseek']);
const PAGES = { gemini: 'https://aistudio.google.com/rate-limit', groq: 'https://console.groq.com/settings/limits', openrouter: 'https://openrouter.ai/settings/keys', anthropic: 'https://platform.claude.com/settings/billing', openai: 'https://platform.openai.com/usage', xai: 'https://console.x.ai', deepseek: 'https://platform.deepseek.com/usage', brave: 'https://api-dashboard.search.brave.com', agentmail: 'https://console.agentmail.to', supermemory: 'https://console.supermemory.ai' };
// rows: { name, used, max, sure }. sure: the service said the number itself.
function limitOf(id, { counted, thisMonth, learned = {}, check = null, own = '', mail = null }) {
  const today = model => counted.models.find(m => m.model === model)?.today || 0;
  if (id === 'gemini' || id === 'groq') {
    const free = FREE[id], named = Object.keys(free).filter(m => m !== '*'), seen = counted.models.filter(m => m.month).map(m => m.model);
    const models = [...new Set([own, ...seen, ...(id === 'gemini' ? ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'] : named)])].filter(Boolean);
    return { rows: models.map(m => { const told = learned[`${id}|${m}`], max = told ? told.max : free[m] ?? free['*'] ?? null; return { name: m, used: today(m), max, sure: !!told }; }), per: 'day', note: id === 'gemini' ? 'Limits are for each model on the free plan and start again at midnight Pacific time. Numbers with "about" come from other sites, because Google does not publish them. Everything that uses a key from the same Google project shares them.' : 'Limits are for each model on the free plan. Groq also limits how much text fits in a day.' };
  }
  if (id === 'openrouter') { const f = check?.free; return { rows: [{ name: 'Free models', used: f ? f.used : counted.today.requests, max: f ? f.limit : OPENROUTER, sure: !!f }], per: 'day', note: 'Starts again at midnight UTC. It is 1,000 a day once an account has bought $10 of credit.' + (check?.cap ? ` This key may spend $${check.cap}, with $${check.left} left.` : '') }; }
  if (id === 'brave') return { rows: [{ name: 'Searches', used: thisMonth, max: BRAVE, sure: false }], per: 'month', note: 'Brave gives $5 of credit each month, which is about 1,000 searches.' };
  if (id === 'agentmail') return { rows: [{ name: 'Emails sent today', used: mail.day, max: MAIL.day, sure: true }, { name: 'Emails sent this month', used: mail.month, max: MAIL.month, sure: true }], per: '', note: 'This is AgentMail\'s free plan. Only emails that Golem sent are counted here.' };
  if (id === 'supermemory') return { rows: [], note: 'The free plan has $5 of credit each month. Only Supermemory\'s own page shows how much is left.' };
  if (PREPAID.has(id)) return { rows: [], note: 'This key has no free limit. You pay for what you use, until the credit you bought is gone.' };
  return { rows: [], note: id === 'ollama' ? 'Runs on this PC, so there is no limit.' : 'Golem does not know this server\'s limit.' };
}
module.exports = { limitOf, PAGES, FREE };
