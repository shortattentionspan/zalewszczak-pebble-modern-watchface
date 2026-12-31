// A hand's colour is a scheme colour (0-2), no fill (3) or its own Pebble colour byte (192-255); 1-bit screens have no own colour.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const ROOT = path.join(__dirname, '../../src/pkjs');

for (const platform of ['emery', 'basalt', 'flint']) {
  test('hand colour codes (' + platform + ')', () => {
    const store = {};
    global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    global.Pebble = { getActiveWatchInfo: () => ({ platform }) };
    Object.keys(require.cache).filter((f) => f.startsWith(ROOT)).forEach((f) => delete require.cache[f]);
    const watch = require('../../src/pkjs/platform');
    const codecs = require('../../src/pkjs/settings/settings-codecs');
    const code = (v) => { store['CONFIG_HAND_SEC_COLOR'] = store['CONFIG_HAND_SEC_COLOR' + watch.suffix] = v; return codecs.handSecColorCode(); };
    assert.deepStrictEqual(['0', '1', '2', '3'].map(code), [0, 1, 2, 3]);
    assert.deepStrictEqual(['224', '192', '255'].map(code), watch.mono ? [1, 1, 1] : [224, 192, 255]);
    assert.deepStrictEqual(['', 'custom', '100', '-5'].map(code), [1, 1, 1, 0]);
  });
}
