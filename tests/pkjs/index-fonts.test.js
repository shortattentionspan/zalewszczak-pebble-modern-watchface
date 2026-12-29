// The digit fonts of the indices: same ids and sizes on the phone and in the C table, and used for pictures on a reversed dial.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const tables = fs.readFileSync(path.join(ROOT, 'src/c/fonts/font_lookup.c'), 'utf8').split('#else\n// B&W');

for (const platform of ['emery', 'gabbro', 'flint', 'basalt']) {
  test('index fonts and reversed pictures (' + platform + ')', () => {
    const store = {};
    global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    global.Pebble = { getActiveWatchInfo: () => ({ platform }) };
    Object.keys(require.cache).filter((f) => f.startsWith(path.join(ROOT, 'src/pkjs'))).forEach((f) => delete require.cache[f]);
    const watch = require('../../src/pkjs/platform');
    const lookups = require('../../src/pkjs/presets-lookups');
    const codecs = require('../../src/pkjs/settings/settings-codecs');
    const set = (key, value) => { store[key] = store[key + watch.suffix] = value; };

    lookups.FONT_LOOKUP.filter((f) => f.indicesOnly).forEach((f) => {
      assert.match(tables[watch.compact ? 1 : 0], new RegExp('\\[' + f.id + '\\] = \\{ [^\\n]*\\.height = ' + f.sizePx + ','), f.label);
      assert.strictEqual(watch.bwFont(f.id), f.id, f.label + ' is offered but not shipped');
    });

    set('CONFIG_BIG_ANALOG_MARKER_STYLE', '3');
    assert.strictEqual(codecs.bigAnalogMarkerStyleCode(), 3);
    set('CONFIG_REVERSE_DIAL', 'true');
    assert.strictEqual(codecs.bigAnalogMarkerStyleCode(), 8);
    assert.strictEqual(codecs.markerTextFontCode(), 30);

    if (watch.compact) return;
    const sync = require('../../src/pkjs/bg-image/marker-image-sync');
    sync.applyUpdate({ name: 'modern_p_background.png', w: 8, h: 8, data: 'A'.repeat(43) });
    set('CONFIG_BIG_ANALOG_MARKER_STYLE', '20');
    assert.strictEqual(sync.current().name, 'modern_p_background.png');
    assert.strictEqual(codecs.bigAnalogMarkerStyleCode(), 8, 'a downloaded picture with a known font');
    assert.strictEqual(codecs.markerTextFontCode(), 37);
    sync.applyUpdate({ name: 'u:mine', w: 8, h: 8, data: 'A'.repeat(43) });
    assert.strictEqual(codecs.bigAnalogMarkerStyleCode(), 20, 'an upload stays a picture');
  });
}
