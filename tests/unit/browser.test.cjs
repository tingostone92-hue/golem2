'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { safeURL } = require('../../src/main/browser.cjs');

test('the Golem browser accepts only complete http and https URLs without credentials', () => {
  assert.equal(safeURL(' https://example.com/path '), 'https://example.com/path');
  assert.equal(safeURL('http://example.com/'), 'http://example.com/');
  for (const value of ['file:///etc/passwd', 'javascript:alert(1)', 'https://user:pass@example.com', 'example.com']) {
    assert.throws(() => safeURL(value), /complete website address|only opens http and https/);
  }
});
