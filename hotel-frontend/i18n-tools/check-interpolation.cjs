const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const i18next = require('../staff-admin/node_modules/i18next');
const { createTranslator } = require('../public-web/node_modules/next-intl');

const staff = i18next.createInstance();
staff.init({
  lng: 'en',
  initAsync: false,
  defaultNS: 'test',
  keySeparator: false,
  resources: {
    en: { test: { 'balance.notice': 'Room {{room}} has {{count}} tasks' } },
  },
});
assert.equal(staff.t('balance.notice', { room: '101', count: 2 }), 'Room 101 has 2 tasks');

const customer = createTranslator({
  locale: 'en',
  messages: { test: { notice: 'Room {room} has {count} tasks' } },
});
assert.equal(customer('test.notice', { room: '101', count: 2 }), 'Room 101 has 2 tasks');

for (const locale of ['zh-CN', 'en']) {
  const directory = path.join(__dirname, '..', 'public-web', 'src', 'i18n', 'resources', locale);
  for (const file of fs.readdirSync(directory).filter((name) => name.endsWith('.json'))) {
    const flat = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    const nested = {};
    for (const [key, value] of Object.entries(flat)) {
      const parts = key.split('.');
      let target = nested;
      for (const part of parts.slice(0, -1)) target = target[part] || (target[part] = {});
      target[parts.at(-1)] = value;
    }
    const translator = createTranslator({
      locale,
      messages: { test: nested },
      onError: (error) => { throw error; },
    });
    for (const key of Object.keys(flat)) {
      try {
        translator(`test.${key}`);
      } catch (error) {
        throw new Error(`${locale}/${file}:${key}: ${error.message}`);
      }
    }
  }
}
console.log('Staff and Customer parameter interpolation: OK');
