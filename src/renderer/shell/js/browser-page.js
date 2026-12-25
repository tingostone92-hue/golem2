import { h, fill, call, page, toast } from './lib.js';
import { nav } from './state.js';

const duration = milliseconds => {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000), hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60), rest = seconds % 60;
  return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${rest}s` : `${rest}s`;
};

function browserPage(root) {
  const out = h('div.cards'), address = h('input.input', { type: 'url', placeholder: 'Optional: start at a website address', 'aria-label': 'Website address' });
  const draw = async () => {
    try {
      const sessions = await call('browser:logs');
      fill(out, sessions.length ? sessions.map(row => {
        const elapsed = row.lengthMs;
        return h('section.card',
          h('div.row', h('b.grow', new Date(row.startedAt).toLocaleString()), h('span.badge', row.active ? 'Active' : 'Ended')),
          h('p.muted.small', `${row.active ? 'Time elapsed' : 'Session length'}: ${duration(elapsed)}`),
          row.chatId && h('button.btn.sm', { onclick: () => nav.go(`chat/${row.chatId}`) }, 'Open Apollo chat'));
      }) : h('p.none', 'Browser sessions will be recorded here.'));
    } catch (error) {
      toast(error.message || 'Could not load browser session history.', { bad: true });
    }
  };
  const open = async () => {
    try {
      await call('browser:open', { url: address.value.trim() || undefined });
      address.value = '';
      await draw();
    } catch (error) {
      toast(error.message || 'Could not open the Golem Browser.', { bad: true });
    }
  };
  const form = h('form.row', { onsubmit: event => { event.preventDefault(); void open(); } },
    address, h('button.btn.primary', { type: 'submit' }, 'Open Golem Browser'));
  root.append(page('Browser', 'Open links in Golem’s isolated browser and review browser-session activity.', h('section.card', form), out));
  void draw();
  const timer = setInterval(() => { void draw(); }, 1000);
  return () => clearInterval(timer);
}

export function installBrowserPage(addView) { addView('browser', browserPage); }
