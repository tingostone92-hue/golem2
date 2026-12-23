'use strict';
// Pretends to be the parts of GitHub that the Workshop reads: golem2, its copy, the branches there and the test runs.
const http = require('node:http'), MAIN = 'a'.repeat(40);
async function fakeWorkshop({ key = 'github_pat_' + 'a1B2'.repeat(12) } = {}) {
  const st = { key, branches: {}, runs: [], publish: [], releases: [], log: '', noActions: false, noCopy: false, seen: [], main: MAIN };
  const api = http.createServer((q, r) => {
    const say = (code, body) => { r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(typeof body === 'string' ? body : JSON.stringify(body)); }, u = decodeURIComponent(q.url.split('?')[0]), query = new URL(q.url, 'http://x').searchParams; st.seen.push(q.method + ' ' + q.url);
    if (q.headers.authorization !== 'Bearer ' + st.key) return say(401, {}); const [, repo, ...rest] = u.split('/'), at = '/' + rest.join('/'), copy = repo === 'golem-workshop'; if (copy && st.noCopy) return say(404, {}); if (at.startsWith('/actions') && st.noActions) return say(403, {});
    if (at === '/commits') return say(200, [{ sha: MAIN }]); if (at === '/commits/main') return say(200, { sha: st.main }); if (!copy && at === '/releases') return say(200, st.releases); if (!copy && at === '/actions/workflows/publish.yml/runs') return say(200, { workflow_runs: st.publish });
    if (at === '/actions/runs') return say(200, { workflow_runs: st.runs.filter(x => !query.get('head_sha') || x.head_sha === query.get('head_sha')) });
    if (copy) {
      const ref = /^\/git\/ref\/heads\/(.+)$/.exec(at), cmp = /^\/compare\/(\w+)\.\.\.(\w+)$/.exec(at); if (ref) return st.branches[ref[1]] ? say(200, { object: { sha: st.branches[ref[1]].sha } }) : say(404, {});
      if (cmp) { const b = Object.values(st.branches).find(x => x.sha === cmp[2]); return b && cmp[1] === MAIN ? say(200, { files: b.files, commits: [{ commit: { message: b.said || 'Change' } }] }) : say(404, {}); }
      if (/^\/actions\/runs\/\d+\/jobs$/.test(at)) return say(200, { jobs: [{ id: 5, name: 'rules', conclusion: 'failure', steps: [{ name: 'Set up', conclusion: 'success' }, { name: 'Unit tests', conclusion: 'failure' }] }] }); if (at === '/actions/jobs/5/logs') return say(200, st.log);
    }
    return say(404, {});
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  // ChatGPT saves something: a new commit on the branch, and its test run.
  st.push = (branch, sha, files, run = {}) => { st.branches[branch] = { sha, files, said: 'Make the cards smaller' }; st.runs.push({ id: st.runs.length + 1, path: '.github/workflows/check.yml', head_sha: sha, head_branch: branch, status: 'completed', conclusion: 'success', html_url: 'https://github.com/x/actions/runs/1', ...run }); };
  return Object.assign(st, { url: `http://127.0.0.1:${api.address().port}`, close: () => { api.closeAllConnections(); api.close(); } });
}
const CARD = { filename: 'src/renderer/shell/js/usage.js', status: 'modified', changes: 2, patch: "@@ -1,2 +1,2 @@\n // Usage\n-const T = 'Usage';\n+const T = 'What I used';" };
module.exports = { fakeWorkshop, CARD, MAIN };
