'use strict';
// Talks to GolemControl.exe, one JSON line per message.
const { spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const { EventEmitter } = require('node:events');
function command({ packaged, resources, env = process.env }) {
  if (!packaged && env.GOLEM_HELPER) return { file: process.env.GOLEM_NODE || 'node', args: [env.GOLEM_HELPER] };
  const file = packaged ? path.join(resources, 'helper', 'GolemControl.exe') : path.join(__dirname, '../../../helper/bin/GolemControl.exe');
  return process.platform === 'win32' && fs.existsSync(file) ? { file, args: [] } : null;
}
class Helper extends EventEmitter {
  constructor(cmd) { super(); this.cmd = cmd; this.proc = null; this.next = 1; this.waiting = new Map(); this.info = null; }
  get available() { return !!this.cmd; }
  async start() {
    if (this.proc) return this.info; if (!this.cmd) throw new Error('Computer control needs Windows.');
    const p = spawn(this.cmd.file, this.cmd.args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); this.proc = p; let rest = '';
    p.stdout.setEncoding('utf8'); p.stdout.on('data', d => { rest += d; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) { let m; try { m = JSON.parse(l); } catch { continue; } if (m.event) this.emit(m.event, m); else { const w = this.waiting.get(m.id); this.waiting.delete(m.id); if (w) { clearTimeout(w.timer); if (m.ok) w.ok(m.value); else w.no(new Error(m.error || 'It did not work.')); } } } });
    const gone = () => { if (this.proc !== p) return; this.proc = null; this.info = null; for (const w of this.waiting.values()) { clearTimeout(w.timer); w.no(new Error('The computer helper stopped.')); } this.waiting.clear(); this.emit('gone'); };
    p.on('exit', gone); p.on('error', gone); p.stdin.on('error', () => {});
    this.info = await this.call('hello', { pid: process.pid }, 15000); return this.info;
  }
  call(cmd, args = {}, timeout = 20000) {
    return new Promise((ok, no) => {
      if (!this.proc) { no(new Error('The computer helper is not running.')); return; }
      const id = this.next++, timer = setTimeout(() => { this.waiting.delete(id); no(new Error('Windows did not answer in time.')); }, timeout); this.waiting.set(id, { ok, no, timer });
      this.proc.stdin.write(JSON.stringify({ id, cmd, args }) + '\n');
    });
  }
  stop() { const p = this.proc; if (!p) return; try { p.stdin.end(); } catch { /* already closed */ } const t = setTimeout(() => p.kill(), 1500); t.unref?.(); p.once('exit', () => clearTimeout(t)); }
}
module.exports = { Helper, command };
