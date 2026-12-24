'use strict';
const { s, id } = require('../core/schema.cjs'), { Lockers } = require('./lockers.cjs'), { SCOPES } = require('../core/permissions.cjs');
function install({ core, on, ui }) {
  const lockers = core.lockers = new Lockers({ ...core, scopes: SCOPES }), WHO = () => s.str({ min: 1, max: 80 }), byWho = s.obj({ who: WHO() });
  core.permissions.lockers = core.team.lockers = core.chats.lockers = core.notices.lockers = lockers; core.workshop.lockers = () => lockers; const tell = () => { if (!core.sentry.locked) ui.send('lockers', lockers.list()); }; lockers.listeners.add(tell); lockers.listeners.add(() => core.team.emit());
  on('lockers:list', s.none(), () => lockers.list()); on('lockers:get', byWho, v => lockers.show(v.who));
  on('lockers:change', s.obj({ who: WHO(), off: s.bool({ optional: true }), quiet: s.bool({ optional: true }), memory: s.bool({ optional: true }), extra: s.str({ max: 4000, optional: true }), area: s.str({ enum: Object.keys(SCOPES), optional: true }), level: s.num({ int: true, min: 0, max: 4, optional: true }), tool: s.str({ max: 80, optional: true }), allow: s.bool({ optional: true }), ai: s.obj({ provider: s.str({ max: 20 }), model: s.str({ max: 120, optional: true }) }, { optional: true }) }), ({ who, area, level, tool, allow, ...v }) => {
    const no = lockers.get(who).no; lockers.change(who, { ...v, ...(area && level !== undefined ? { levels: { [area]: level } } : {}), ...(tool ? { no: allow ? no.filter(x => x !== tool) : [...no, tool] } : {}) }); return lockers.show(who);
  });
  on('lockers:instruct', s.obj({ who: id(), text: s.str({ min: 1, max: 4000 }) }), v => { lockers.instruct(v.who, v.text); return lockers.show(v.who); }); on('lockers:undo', s.obj({ who: WHO(), id: id() }), v => { lockers.undo(v.id); return lockers.show(v.who); });
}
module.exports = { install };
