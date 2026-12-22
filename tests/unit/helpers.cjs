'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { Store } = require('../../src/main/core/store.cjs'), { Audit } = require('../../src/main/core/audit.cjs'), { Vault } = require('../../src/main/core/vault.cjs');
const { Permissions } = require('../../src/main/core/permissions.cjs'), { Actions } = require('../../src/main/core/actions.cjs');
const protector = require('../protector.cjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'golem-t-'));
function world(opts = {}) {
  const dir = opts.dir || tmp(), key = opts.key || crypto.randomBytes(32), store = new Store({ dir, key, ...opts.store });
  const audit = new Audit(store), vault = new Vault(store, protector()), permissions = new Permissions({ store, audit, now: opts.now }), actions = new Actions({ permissions, audit });
  return { dir, key, store, audit, vault, permissions, actions };
}
// Every byte under a folder, to prove a value is not readable anywhere on disk.
function diskHas(dir, text) { return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).some(f => f.isFile() && fs.readFileSync(path.join(f.parentPath, f.name)).includes(text)); }
module.exports = { protector, tmp, world, diskHas };
