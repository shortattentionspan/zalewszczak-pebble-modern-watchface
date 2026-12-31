// The Pebble app's Notifications plugin has no count of its own: the "Count" entry shows the number of its instances.
const test = require('node:test');
const assert = require('node:assert');

const UUID = 'a-b-c';
const KEY = UUID + '|notifications|notification|count';
const store = {};
let sub = null;
let unsubscribed = 0;
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
global.Pebble = {
  getActiveWatchInfo: () => ({ platform: 'emery' }),
  enumeratePlugins: () => [{ uuid: UUID, name: 'Notifications', sources: [{ category: 'notifications', items: ['notification'],
    properties: { name: ['shortText', 'longText'], app: ['shortText'], app_icon: ['image'] } }] },
  { uuid: 'x', name: 'Other', sources: [{ category: 'phone', items: ['battery'], properties: { level: ['numericValue'] } }] }],
  subscribeToSource: (o) => { sub = o; return { unsubscribe: () => { unsubscribed++; } }; },
};
const pm = require('../../src/pkjs/plugins/plugin-manager');

test('only the Notifications plugin gets a Count entry', () => {
  assert.deepStrictEqual(pm.readCatalogue().sources.map((s) => s.pluginName + ' ' + s.label),
    ['Notifications Name', 'Notifications App', 'Notifications Count', 'Other Level']);
});

test('the count follows the notifications, 0 included, and asks for no message text', () => {
  pm.init(() => {});
  pm.setSlots([KEY]);
  assert.deepStrictEqual(sub.properties, ['app']);
  assert.strictEqual(sub.limit, 200);
  const shown = (n) => { sub.onData({ instances: Array.from({ length: n }, () => ({ properties: {} })) }); return pm.texts()[0]; };
  assert.deepStrictEqual([3, 12, 0, 200].map(shown), ['3', '12', '0', '200']);
  sub.onError({ code: 'PERMISSION_DENIED' });
  assert.strictEqual(pm.texts()[0], 'No access');
  pm.setSlots([]);
  assert.strictEqual(unsubscribed, 1);
});

test('other notification entries still read one instance', () => {
  pm.setSlots([UUID + '|notifications|notification|name#1']);
  assert.deepStrictEqual([sub.properties, sub.limit], [['name'], 2]);
  sub.onData({ instances: [{}, { properties: { name: { shortText: { text: 'Second' } } } }] });
  assert.strictEqual(pm.texts()[0], 'Second');
  pm.setSlots([]);
});
