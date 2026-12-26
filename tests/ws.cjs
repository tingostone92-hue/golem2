'use strict';
// A small WebSocket server side for tests, with nothing to install: enough for Gemini's live line and for the call page.
const crypto = require('node:crypto');
function accept(req, socket) {
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
  const fns = { message: [], close: [] }, fire = (k, v) => fns[k].forEach(f => f(v)); let buf = Buffer.alloc(0), parts = [], kind = 0, over = false;
  const frame = (op, data) => { const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | op, 127, 0, 0, 0, 0]), (() => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; })()]); if (!socket.destroyed) socket.write(Buffer.concat([h, data])); };
  const end = (code = 1006, reason = '') => { if (over) return; over = true; fire('close', { code, reason }); };
  socket.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return; const op = buf[0] & 15, fin = buf[0] & 128; let n = buf[1] & 127, at = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; } const masked = buf[1] & 128; if (buf.length < at + (masked ? 4 : 0) + n) return;
      let data = buf.subarray(at + (masked ? 4 : 0), at + (masked ? 4 : 0) + n); if (masked) { const m = buf.subarray(at, at + 4); data = Buffer.from(data.map((x, i) => x ^ m[i & 3])); } buf = buf.subarray(at + (masked ? 4 : 0) + n);
      if (op === 8) { const code = data.length > 1 ? data.readUInt16BE(0) : 1005; frame(8, data.subarray(0, 2)); socket.end(); end(code, data.subarray(2).toString()); return; } if (op === 9) { frame(10, data); continue; } if (op === 10) continue;
      if (op) { kind = op; parts = []; } parts.push(data); if (fin) { const all = Buffer.concat(parts); parts = []; fire('message', kind === 1 ? all.toString() : all); }
    }
  }); socket.on('close', () => end()); socket.on('error', () => end());
  return { on: (k, f) => fns[k].push(f), send: v => typeof v === 'string' ? frame(1, Buffer.from(v)) : frame(2, Buffer.from(v)), close: (code = 1000, reason = '') => { const b = Buffer.alloc(2); b.writeUInt16BE(code); frame(8, Buffer.concat([b, Buffer.from(reason)])); socket.end(); end(code, reason); }, drop: () => { socket.destroy(); end(); } };
}
module.exports = { accept };
