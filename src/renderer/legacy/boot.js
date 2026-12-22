/* Connects the Golem 2 screens to the Golem 3 window. This frame has no access of its own to disk, keys or the
   internet; everything goes through the host object of the window around it. */
(() => {
  'use strict';
  let host = null;
  try { host = window.parent !== window ? window.parent.GolemHost : null; } catch { /* a foreign page */ }
  if (!host) { document.documentElement.textContent = 'This page only works inside Golem.'; throw new Error('No Golem window around this page.'); }
  window.golemStorage = host.storage;
  window.golemShell = host.shell;
  document.documentElement.classList.add('embedded');
  addEventListener('hashchange', () => host.moved(location.hash.slice(1)));
  document.addEventListener('keydown', e => host.key(e)); // shell shortcuts also work while this frame has the focus
  document.addEventListener('pointerdown', () => host.active(), { passive: true });
  addEventListener('load', () => host.loaded(window));
})();
