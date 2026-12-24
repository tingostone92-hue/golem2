'use strict';
// Pretends to be the parts of GitHub that update requests use: golem2, its copy, the branches there, the test runs and Publish.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { print } = require('../src/main/workshop/map.cjs'), MAIN = 'a'.repeat(40), ROOT = path.join(__dirname, '..');
const walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? /^(vendor|assets|skills|bin|obj|seed\d+)$/.test(e.name) ? [] : walk(`${dir}/${e.name}`) : /\.(cjs|js|css|html|cs)$/.test(e.name) ? [`${dir}/${e.name}`] : []);
async function fakeWorkshop({ key = 'github_pat_' + 'a1B2'.repeat(12) } = {}) {
  const st = { key, branches: {}, runs: [], publish: [], publishJobs: [], releases: [], log: '', files: {}, noActions: false, noStart: 0, noCopy: false, seen: [], pressed: [], blobs: {}, main: MAIN, copyMain: MAIN, newer: null };
  const tree = () => ['src/main', 'src/renderer/shell', 'src/phone', 'helper', 'tests'].flatMap(walk).map(p => { const text = st.newer?.[p] ?? fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n'), sha = print(text); if (st.newer?.[p]) st.blobs[sha] = text; return { path: p, type: 'blob', sha, size: text.length }; });
  const api = http.createServer(async (q, r) => {
    let raw = ''; for await (const c of q) raw += c; const say = (code, body) => { r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)); }, u = decodeURIComponent(q.url.split('?')[0]), query = new URL(q.url, 'http://x').searchParams; st.seen.push(q.method + ' ' + q.url);
    if (q.headers.authorization !== 'Bearer ' + st.key) return say(401, {}); const [, repo, ...rest] = u.split('/'), at = '/' + rest.join('/'), copy = repo === 'ChatGPT-Workspace'; if (copy && st.noCopy) return say(404, {}); if (at.startsWith('/actions') && st.noActions) return say(403, {});
    if (q.method === 'POST') { if (st.noStart) return say(st.noStart, {}); st.pressed.push([repo + at, raw && JSON.parse(raw)]); if (st.cut) { st.cut = false; return q.socket.destroy(); } return say(at.endsWith('/dispatches') ? 204 : 201); }
    if (at === '/commits') return say(200, [{ sha: MAIN }]); if (at === '/commits/main') return st.empty && copy ? say(409, {}) : say(200, { sha: copy ? st.copyMain : st.main }); if (/^\/git\/trees\//.test(at)) return say(200, { tree: tree() }); if (/^\/git\/blobs\//.test(at)) return st.blobs[at.slice(11)] === undefined ? say(404, {}) : say(200, st.blobs[at.slice(11)]);
    if (!copy) { if (at === '/releases') return say(200, st.releases); if (at === '/actions/workflows/publish.yml') return say(200, { id: 1 }); if (at === '/actions/workflows/publish.yml/runs') return say(200, { workflow_runs: st.publish }); if (/^\/actions\/runs\/\d+\/jobs$/.test(at)) return say(200, { jobs: st.publishJobs }); }
    if (at === '/actions/runs') return say(200, { workflow_runs: st.runs.filter(x => !query.get('head_sha') || x.head_sha === query.get('head_sha')) });
    if (copy) {
      const ref = /^\/git\/ref\/heads\/(.+)$/.exec(at), cmp = /^\/compare\/(\w+)\.\.\.(\w+)$/.exec(at); if (ref) return st.branches[ref[1]] ? say(200, { ref: st.branches[ref[1]].ref || 'refs/heads/' + ref[1], object: { sha: st.branches[ref[1]].sha } }) : say(404, {});
      if (at.startsWith('/contents/')) return st.files[at.slice(10)] === undefined ? say(404, {}) : say(200, st.files[at.slice(10)]);
      if (cmp) { const b = Object.values(st.branches).find(x => x.sha === cmp[2]); return b && cmp[1] === MAIN ? say(200, { files: b.files, commits: [{ commit: { message: b.said || 'Change' } }] }) : say(404, {}); }
      if (/^\/actions\/runs\/\d+\/jobs$/.test(at)) return say(200, { jobs: [{ id: 5, name: 'rules', conclusion: 'failure', steps: [{ name: 'Set up', conclusion: 'success' }, { name: 'Unit tests', conclusion: 'failure' }] }] }); if (at === '/actions/jobs/5/logs') return say(200, st.log);
    }
    return say(404, {});
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  // ChatGPT saves something: a new commit on the branch, and its test run.
  st.push = (branch, sha, files, run = {}) => { st.branches[branch] = { sha, files, said: 'Give the usage page a new name' }; st.runs.push({ id: st.runs.length + 1, path: '.github/workflows/check.yml', head_sha: sha, head_branch: branch, status: 'completed', conclusion: 'success', html_url: 'https://github.com/x/actions/runs/1', ...run }); };
  st.release = (version, sha, more = {}) => st.releases.unshift({ tag_name: 'v' + version, body: `x\nWorkshop change: \`${sha}\``, assets: [{ name: `Golem-Setup-${version}.exe`, state: 'uploaded', digest: 'sha256:' + 'c'.repeat(64) }], ...more });
  return Object.assign(st, { url: `http://127.0.0.1:${api.address().port}`, close: () => { api.closeAllConnections(); api.close(); } });
}
const CARD = { filename: 'src/renderer/shell/js/usage.js', status: 'modified', changes: 2, patch: "@@ -1,2 +1,2 @@\n // Usage\n-const T = 'Usage';\n+const T = 'What I used';" };
module.exports = { fakeWorkshop, CARD, MAIN };
