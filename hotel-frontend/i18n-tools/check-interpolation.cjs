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
      assert.ok(value.trim().length > 0, `Empty translation value in public-web/${locale}/${file}:${key}`);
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
    for (const [key, value] of Object.entries(flat)) {
      const params = {};
      for (const match of value.matchAll(/\{([a-zA-Z][\w]*)\}/g)) {
        params[match[1]] = '1';
      }
      try {
        translator(`test.${key}`, params);
      } catch (error) {
        throw new Error(`${locale}/${file}:${key}: ${error.message}`);
      }
    }
  }
}

// Contract check 1: verify all dynamic label keys in staff-admin/src/i18n/business-labels.ts exist in common.json
const labelsSource = fs.readFileSync(
  path.join(__dirname, '..', 'staff-admin', 'src', 'i18n', 'business-labels.ts'),
  'utf8',
);
const staffCommonZh = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'staff-admin', 'src', 'i18n', 'resources', 'zh-CN', 'common.json'), 'utf8'),
);
const staffCommonEn = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'staff-admin', 'src', 'i18n', 'resources', 'en', 'common.json'), 'utf8'),
);
for (const [key, value] of Object.entries(staffCommonZh)) {
  assert.ok(value.trim().length > 0, `Empty translation value in staff-admin/zh-CN/common.json:${key}`);
}
for (const [key, value] of Object.entries(staffCommonEn)) {
  assert.ok(value.trim().length > 0, `Empty translation value in staff-admin/en/common.json:${key}`);
}
for (const match of labelsSource.matchAll(/'((?:payrollBlocked|checkoutAttention|timeReason|settlementReason|financeException|taskDetail|timelineEvent|folioItem|folioDesc|funding)\.[a-zA-Z0-9_]+)'/g)) {
  const key = match[1];
  assert.ok(key in staffCommonZh, `Missing zh-CN common.json key for business-labels.ts: ${key}`);
  assert.ok(key in staffCommonEn, `Missing en common.json key for business-labels.ts: ${key}`);
}

// Contract check 2: prevent React Compiler from freezing i18next.t(..., { ns: 'common' }) without lng in Staff pages
const staffPagesDir = path.join(__dirname, '..', 'staff-admin', 'src', 'pages');
for (const entry of fs.readdirSync(staffPagesDir)) {
  if (!entry.endsWith('.tsx')) continue;
  const content = fs.readFileSync(path.join(staffPagesDir, entry), 'utf8');
  const stale = content.match(/i18next\.t\([^,]+,\s*\{\s*ns:\s*'[^']+'\s*\}\)/g);
  assert.equal(stale, null, `staff-admin/src/pages/${entry} has i18next.t without lng: ${stale?.[0]}`);
}

// Contract check 3: verify obsolete Phase-1 compatibility files remain removed
assert.ok(!fs.existsSync(path.join(__dirname, '..', 'public-web', 'src', 'i18n', 'LocaleProvider.tsx')),
  'Legacy public-web LocaleProvider.tsx should remain removed');
assert.ok(!fs.existsSync(path.join(__dirname, '..', 'staff-admin', 'src', 'i18n', 'locale-context.ts')),
  'Legacy staff-admin locale-context.ts should remain removed');

console.log('Staff and Customer parameter interpolation and Phase 4 regression contracts: OK');
