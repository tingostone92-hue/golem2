'use strict';
// Pretends to be GitHub's release pages. Like the real one, it sends downloads on to another server.
const http = require('node:http'), { createHash } = require('node:crypto');
async function fakeGitHub({ version, file, key = '', port = 0, notes = '## New\n- Better' }) {
  const seen = { auth: [], fileAuth: [], downloads: 0 }, opts = { key, bend: false, cut: false, digest: 'sha256:' + createHash('sha256').update(file).digest('hex') };
  const files = http.createServer((q, r) => { seen.fileAuth.push(q.headers.authorization || ''); seen.downloads++; const b = opts.bend ? Buffer.from(file).fill(1, 0, 1) : file; if (opts.cut) { r.writeHead(200, { 'Content-Length': b.length }); r.write(b.subarray(0, b.length >> 1)); setTimeout(() => r.destroy(), 20); } else r.end(b); });
  await new Promise(r => files.listen(0, 'localhost', r));
  const api = http.createServer((q, r) => {
    seen.auth.push(q.headers.authorization || ''); const say = (code, body) => { r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(body)); }, sent = (q.headers.authorization || '').slice(7);
    if (opts.key && sent !== opts.key) return say(sent ? 401 : 404, { message: 'Not Found' });
    if (q.url.startsWith('/releases?')) return say(200, [{ tag_name: 'v0.0.1', assets: [] }, { tag_name: 'v99.0.0', draft: true, assets: [] }, { tag_name: 'v98.0.0', assets: [{ id: 5, name: 'Golem-Setup-98.0.0.exe', state: 'uploaded', size: 10 }] }, { tag_name: 'v' + version, prerelease: true, body: notes, assets: [{ id: 7, name: `Golem-Setup-${version}.exe`, state: 'uploaded', size: file.length, digest: opts.digest }] }]);
    if (q.url === '/releases/assets/7' && q.headers.accept === 'application/octet-stream') { r.writeHead(302, { Location: `http://localhost:${files.address().port}/file` }); return r.end(); }
    return say(404, {});
  });
  await new Promise(r => api.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${api.address().port}`, seen, opts, close: () => { for (const s of [api, files]) { s.closeAllConnections(); s.close(); } } };
}
module.exports = { fakeGitHub };
