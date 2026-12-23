'use strict';
// Lessons that come with Golem for agents that write code. Each such agent gets them once, as its own lessons: they can be
// changed, switched off and deleted like any other, and what the owner deleted does not come back.
const { sameTopic, MOST } = require('./lessons.cjs');
const SET = '4.10', CODER = /\b(cod(e|er|es|ing)|program(s|mer|ming)?|develop(er|s|ment)?|software|scripts?|web ?(site|page|app)s?)\b|code|coder/i;
const LESSONS = [
  ['Newest first', 'When a list is "newest first", sort it by the date the person entered, not by when it was added, and sort again after every change.'],
  ['Today and this week', 'When code needs today or this week, use getFullYear, getMonth and getDate. toISOString is UTC, so in the evening it is already tomorrow.'],
  ['Which tests really ran', 'When you are asked which tests you checked, name only checks that Golem ran. Call the others "not run" and say how to try them.'],
  ['The plan and the code agree', 'When you wrote a plan, compare each line of it with the finished code and correct the one that is wrong before you answer.'],
  ['Only say what is there', 'When you describe what you built, name only what you can point to in the code, and list every wish that is not met.'],
  ['Repeated buttons', 'When a button repeats in a list, give each its own label, such as "Delete Lacrosse, March 3, 60 minutes".'],
  ['Where the code goes', 'When you make a page or an app, save it with make_creation. Do not paste its code into the answer, and never make up an id.']
];
function giveStarter({ store, team, lessons }) {
  const had = store.get('starter-lessons', {}); let n = 0;
  for (const a of team.own()) {
    if (had[a.id] === SET || !CODER.test(`${a.name} ${a.role}`)) continue;
    for (const [topic, rule] of LESSONS) { const mine = lessons.list(a.id); if (mine.length < MOST && !mine.some(l => sameTopic(l.topic, topic))) { lessons.learn(a.id, { topic, rule, ok: true }); n++; } }
    store.update('starter-lessons', {}, o => { o[a.id] = SET; });
  }
  return n;
}
module.exports = { giveStarter, LESSONS, CODER };
