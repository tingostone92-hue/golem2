'use strict';
// A page Golem made can get stuck in an endless loop. It runs in a process of its own, so Golem keeps working, but that process
// would go on using the computer after the page is closed. This ends it.
function watchFrames(contents, { fromId, metrics, kill, every = 1500 }) {
  const known = new Map(); let timer = null; // process id: how often it was seen without a page
  const own = () => { try { return contents.isDestroyed() ? 0 : contents.getOSProcessId(); } catch { return 0; } };
  const used = () => { try { return new Set(contents.mainFrame.framesInSubtree.map(f => { try { return f.osProcessId; } catch { return 0; } })); } catch { return new Set(); } };
  const end = pid => { known.delete(pid); if (pid !== own() && metrics().some(m => m.pid === pid && m.type === 'Tab')) try { kill(pid); } catch { /* it ended by itself */ } };
  const look = () => { const now = used(); for (const [pid, n] of known) if (now.has(pid)) known.set(pid, 0); else if (n >= 1) end(pid); else known.set(pid, n + 1); if (!known.size) { clearInterval(timer); timer = null; } };
  contents.on('did-frame-navigate', (_e, url, _code, _text, isMain, process, routing) => {
    if (isMain || !String(url).startsWith('golem://creation/')) return; let pid = 0; try { pid = fromId(process, routing)?.osProcessId; } catch { /* already gone */ }
    if (!pid || pid === own()) return; known.set(pid, 0); if (!timer) { timer = setInterval(look, every); timer.unref?.(); }
  });
  return { stopAll() { clearInterval(timer); timer = null; for (const pid of [...known.keys()]) end(pid); }, known };
}
module.exports = { watchFrames };
