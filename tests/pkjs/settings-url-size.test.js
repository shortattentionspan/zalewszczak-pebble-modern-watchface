// The settings page is one data: URL, and Chromium (the phone's web view) refuses URLs over 2 MB (2097152 characters).
// Keep room below that: the page also carries the user's saved presets and logs.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '../../src/pkjs');

for (const platform of ['emery', 'gabbro', 'flint', 'diorite', 'basalt']) {
  test('settings page URL stays well below 2 MB (' + platform + ')', () => {
    const code = `
      const store = {}, on = {}; let html, url;
      global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; }, length: 0, key: () => null };
      global.Pebble = { getActiveWatchInfo: () => ({ platform: '${platform}' }), addEventListener(e, f) { on[e] = f; },
        sendAppMessage() {}, enumeratePlugins: () => [], openURL(u) { url = u; } };
      global.setInterval = () => 0; global.setTimeout = () => 0; console.log = () => {};
      require(${JSON.stringify(ROOT + '/index.js')});
      const page = require(${JSON.stringify(ROOT + '/config-page.js')}), build = page.buildConfigHtml;
      page.buildConfigHtml = (c) => (html = build(c));
      on.showConfiguration();
      const body = url.slice(url.indexOf(',') + 1);
      process.stdout.write(JSON.stringify({ length: url.length, same: decodeURIComponent(body) === html, clean: /^[!-~]*$/.test(url) && !/[#?&"<> ]/.test(body) }));`;
    const r = JSON.parse(execFileSync(process.execPath, ['-e', code], { encoding: 'utf8' }));
    assert.ok(r.length < 2000000, 'URL is ' + r.length + ' characters');
    assert.ok(r.same, 'the URL does not decode to the page');
    assert.ok(r.clean, 'the URL holds characters that must be escaped');
  });
}
