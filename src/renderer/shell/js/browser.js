import { h, fill, call, toast } from './lib.js';

const $ = id => document.getElementById(id), tabs = $('tabs'), area = $('web-area'), address = $('address'), prompt = $('apollo-input'), output = $('messages'), teamList = $('team-list');
let current = { tabs: [], active: '', sessionId: '' }, chatId = '', entries = [], busy = false;
const urlFor = text => {
  const value = text.trim();
  if (!value) throw new Error('Enter a website address or search.');
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[\w.-]+\.[a-z]{2,}(?:\/|$)/i.test(value)) return 'https://' + value;
  return 'https://www.google.com/search?q=' + encodeURIComponent(value);
};
function updateBounds() {
  const rect = area.getBoundingClientRect();
  call('browser:bounds', { x: rect.x, y: rect.y, width: rect.width, height: rect.height }).catch(() => {});
}
function draw() {
  fill(tabs, ...current.tabs.map(tab => {
    const b = h('button.browser-tab', { class: tab.id === current.active ? 'on' : '', role: 'tab', 'aria-selected': String(tab.id === current.active), onclick: () => call('browser:tab-select', { id: tab.id }) },
      h('span', tab.title || 'New tab'), h('i', { onclick: e => { e.stopPropagation(); call('browser:tab-close', { id: tab.id }); } }, '×'));
    return b;
  }));
  const active = current.tabs.find(tab => tab.id === current.active);
  if (active && document.activeElement !== address) address.value = active.url;
  updateBounds();
}
function drawMessages() {
  fill(output, entries.map(row => h('p', h('b', row.who + ': '), row.text)));
  output.scrollTop = output.scrollHeight;
}
async function open(url) {
  current = await call('browser:open', { url });
  draw();
}
async function refreshChat(id) {
  if (!id) return;
  try {
    const chat = await call('chats:get', { id });
    entries = chat.messages.slice(-12).map(m => ({ who: m.role === 'user' ? 'You' : m.agent === 'orchestrator' ? 'Apollo' : 'Agent', text: m.text || (m.running ? 'Working…' : '') }));
    if (chat.partial?.text) entries.push({ who: 'Apollo', text: chat.partial.text });
    drawMessages();
    busy = !!chat.running;
    $('ask').disabled = $('deploy').disabled = busy;
    if (busy) setTimeout(() => refreshChat(id), 750);
  } catch (e) { toast(e.message, { bad: true }); }
}
async function ask(event) {
  event?.preventDefault();
  const text = prompt.value.trim();
  if (!text || busy) return;
  prompt.value = '';
  busy = true;
  $('ask').disabled = $('deploy').disabled = true;
  try {
    const res = await call('browser:ask', { text, chatId });
    chatId = res.chatId;
    await refreshChat(chatId);
  } catch (e) {
    prompt.value = text;
    toast(e.message, { bad: true });
  } finally {
    busy = false;
    $('ask').disabled = $('deploy').disabled = false;
  }
}
async function deploy() {
  const text = prompt.value.trim(), agent = $('mission-agent').value;
  if (!text || busy) return;
  prompt.value = '';
  busy = true;
  $('ask').disabled = $('deploy').disabled = true;
  try {
    const res = await call('browser:deploy', { text, agent });
    chatId = res.chatId;
    entries.push({ who: 'Apollo', text: `Mission started for ${res.agentName}.` });
    drawMessages();
    await refreshChat(chatId);
  } catch (e) {
    prompt.value = text;
    toast(e.message, { bad: true });
  } finally {
    busy = false;
    $('ask').disabled = $('deploy').disabled = false;
  }
}
async function loadTeam() {
  const team = await call('team:get');
  const agents = team.agents.filter(a => ['assignment-bot', 'calendar-bot', 'gradebot', 'rubric-chaser', 'progress-report-bot'].includes(a.id));
  fill($('mission-agent'), agents.map(a => h('option', { value: a.id }, a.name)));
  fill(teamList, agents.map(a => h('div', h('b', a.name), h('span', a.role))));
}

$('back').onclick = () => call('browser:back');
$('forward').onclick = () => call('browser:forward');
$('reload').onclick = () => call('browser:reload');
$('go').onclick = () => { try { call('browser:navigate', { url: urlFor(address.value) }).then(draw); } catch (e) { toast(e.message, { bad: true }); } };
$('new-tab').onclick = () => call('browser:tab-new', { url: 'https://www.google.com/' }).then(draw);
$('end').onclick = () => call('browser:end');
$('team-toggle').onclick = () => { teamList.hidden = !teamList.hidden; };
$('apollo-form').onsubmit = ask;
$('deploy').onclick = deploy;
address.onkeydown = e => { if (e.key === 'Enter') $('go').click(); };
addEventListener('resize', updateBounds);
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'w') { e.preventDefault(); call('browser:end'); } });
window.golem.on((type, data) => { if (type === 'browser-state') { current = data; draw(); } });

Promise.all([loadTeam(), call('browser:state')]).then(([, state]) => { current = state; draw(); }).catch(e => toast(e.message, { bad: true }));
