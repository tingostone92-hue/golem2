// What the window knows right now, plus a tiny event bus. The main process stays the source of truth.
export const state = { locked: false, app: {}, prefs: {}, ai: {}, permissions: { scopes: [] }, approvals: [], chats: [], notices: [], meta: {}, problems: [], today: null, time: { appSeconds: 0, agentSeconds: 0 }, pendingMemories: 0, team: { agents: [], projects: [] }, accounts: [], mail: { unread: {}, accounts: [], drafts: 0 }, sentry: {}, features: {} };
const subs = new Map();
export const on = (type, fn) => { if (!subs.has(type)) subs.set(type, new Set()); subs.get(type).add(fn); return () => subs.get(type).delete(fn); };
export const emit = (type, data) => { for (const fn of subs.get(type) || []) fn(data); };
// A view calls this so its listeners stop when the owner leaves it.
export function scope() { const offs = []; return { on: (t, fn) => offs.push(on(t, fn)), every: (ms, fn) => { const t = setInterval(fn, ms); offs.push(() => clearInterval(t)); }, add: fn => offs.push(fn), end: () => { for (const f of offs.splice(0)) f(); } }; }
export const nav = { go: () => {}, back: () => {}, chat: () => {}, voice: () => {} };
