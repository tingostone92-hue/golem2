'use strict';
// Checks for a page that was just made. The AI writes them from what the owner asked for, Golem runs them in the test window.
// So "tested" always means that something really ran, also when a light model says it tested something.
const { clip } = require('../core/util.cjs');
const MOST = 10, SCRIPT = 3000;
const text = (description, max) => ({ type: 'string', description, maxLength: max });
const TOOL = { name: 'run_checks', description: 'Runs small tests in the page you made and gives back what really happened.', parameters: { type: 'object', required: ['checks'], properties: {
  checks: { type: 'array', maxItems: MOST, description: 'One for each thing the owner asked for that can be tested, the most important first.', items: { type: 'object', required: ['name', 'script'], properties: { name: text('What must be true, in plain words: "Newest first goes by the date of the session"', 120), script: text('JavaScript that uses the page like a person would and returns true, or a sentence that says what is wrong', SCRIPT), after_reload: text('Only to test that something is kept: JavaScript that runs after the page was opened again, and returns true or what is wrong', SCRIPT) } } },
  looks_wrong: { type: 'array', maxItems: 5, description: 'Only real problems you can see in the pictures: text cut off or unreadable, a broken or empty layout. Leave out when it looks fine.', items: { type: 'string' } } } } };
const HOW = `Write checks that prove the page does what the owner asked for, and call run_checks with them. Do not change the page now.
- Every check starts with a freshly opened page without saved data, so it sets up what it needs by itself.
- You can use: $(selector), $$(selector) as an array, type(selector or element, value), click(selector or element), await wait(ms). Use only ids, classes and texts that are in the code.
- Return true when it works. Otherwise return what was wrong with the value you found, such as "the first row shows March 1".
- Test the result the owner sees, with cases that can go wrong: a wrong input, an entry with an older date added last, deleting one, totals of this week and of last week, and what is kept after opening it again.`;

// Mistakes that can be seen in the code itself, without an AI.
function lint(code) {
  const out = [];
  if (/toISOString\(\)\s*\.\s*(?:(?:slice|substring|substr)\(\s*0\s*,\s*10\s*\)|split\(\s*['"`]T['"`]\s*\))/.test(code) && !/getTimezoneOffset/.test(code)) out.push('It takes the date from toISOString(), which is the date in UTC. In the evening in America that is already tomorrow, so "today" and "this week" are wrong. Build it from getFullYear(), getMonth() + 1 and getDate().');
  const box = /(?<![.\w$])(?:window\.)?(alert|confirm|prompt)\s*\(/.exec(code); if (box && !new RegExp(`function\\s+${box[1]}\\b|\\b(?:const|let|var)\\s+${box[1]}\\b`).test(code)) out.push(`It uses ${box[1]}(), which does nothing in Golem. Show the message or the question in the page.`);
  return out;
}
// What the AI sent, made safe to run through. A check that cannot fail proves nothing and is left out.
function clean(args) {
  const checks = (Array.isArray(args?.checks) ? args.checks : []).filter(c => c && typeof c.name === 'string' && typeof c.script === 'string' && c.name.trim()).map(c => ({ name: clip(c.name.replace(/\s+/g, ' ').trim(), 120), script: c.script.slice(0, SCRIPT), after: typeof c.after_reload === 'string' ? c.after_reload.slice(0, SCRIPT) : '' })).filter(c => /[$]|document|localStorage/.test(c.script + c.after)).slice(0, MOST);
  return { checks, looks: (Array.isArray(args?.looks_wrong) ? args.looks_wrong : []).filter(t => typeof t === 'string' && t.trim().length > 8).map(t => 'In the picture: ' + clip(t.trim(), 200)).slice(0, 5) };
}
// One sentence about what ran, for the owner and for the next agent.
function report(title, checks) {
  if (!checks?.length) return `Golem opened "${title}" but ran no checks of what it does.`; const bad = checks.filter(c => !c.ok);
  return bad.length ? `Golem ran ${checks.length} checks in "${title}": ${checks.length - bad.length} passed. Not working: ${bad.map(c => c.name).join('; ')}.` : `Golem ran ${checks.length === 1 ? '1 check' : checks.length + ' checks'} in "${title}", and all passed.`;
}
module.exports = { TOOL, HOW, lint, clean, report };
