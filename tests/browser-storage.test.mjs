import test from 'node:test';
import assert from 'node:assert/strict';
import { readPreference, writePreference } from '../src/browser-storage.js';
import { track } from '../src/telemetry.js';
test('privacy restrictions cannot crash consent or analytics; choice survives in memory', () => {
  globalThis.window = Object.defineProperty({}, 'localStorage', { get() { throw new DOMException('Access denied', 'SecurityError'); } });
  try {
    assert.equal(readPreference('axiom-analytics'), null);
    assert.doesNotThrow(() => track('pricing_view'));
    assert.doesNotThrow(() => writePreference('axiom-analytics', 'declined'));
    assert.equal(readPreference('axiom-analytics'), 'declined');
    assert.doesNotThrow(() => track('pricing_view'));
    writePreference('axiom-analytics', 'accepted');
    assert.doesNotThrow(() => track('pricing_view'));
  } finally { delete globalThis.window; }
});
