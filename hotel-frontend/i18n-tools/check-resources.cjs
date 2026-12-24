const fs = require('node:fs');
const path = require('node:path');
const ts = require('../staff-admin/node_modules/typescript');

const root = path.resolve(__dirname, '..');
const apps = ['staff-admin', 'public-web'];
const updateBaseline = process.argv.includes('--baseline');
const baselinePath = path.join(__dirname, 'migration-baseline.json');
const baseline = fs.existsSync(baselinePath)
  ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : {};
const current = {};
let errors = 0;

function report(message) {
  console.error(message);
  errors += 1;
}

function placeholders(text) {
  return [...text.matchAll(/\{\{?([a-zA-Z][\w]*)\}?\}/g)]
    .map((match) => match[1]).sort().join(',');
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : /\.(ts|tsx)$/.test(entry.name) ? [target] : [];
  });
}

for (const app of apps) {
  const sourceRoot = path.join(root, app, 'src');
  const resourceRoot = path.join(sourceRoot, 'i18n', 'resources');
  const translated = new Map();
  const zhFiles = fs.readdirSync(path.join(resourceRoot, 'zh-CN')).sort();
  const enFiles = fs.readdirSync(path.join(resourceRoot, 'en')).sort();
  if (JSON.stringify(zhFiles) !== JSON.stringify(enFiles)) report(`${app}: locale resource files differ`);
  for (const file of zhFiles) {
    if (!file.endsWith('.json')) continue;
    for (const locale of ['zh-CN', 'en']) {
      const raw = fs.readFileSync(path.join(resourceRoot, locale, file), 'utf8');
      const topLevelKeys = [...raw.matchAll(/^  "((?:\\.|[^"\\])+)":/gm)].map((match) => match[1]);
      if (topLevelKeys.length !== new Set(topLevelKeys).size) report(`${app}/${locale}/${file}: duplicate resource key`);
    }
    const zh = JSON.parse(fs.readFileSync(path.join(resourceRoot, 'zh-CN', file), 'utf8'));
    const en = JSON.parse(fs.readFileSync(path.join(resourceRoot, 'en', file), 'utf8'));
    const zhKeys = Object.keys(zh).sort();
    const enKeys = Object.keys(en).sort();
    if (JSON.stringify(zhKeys) !== JSON.stringify(enKeys)) report(`${app}/${file}: locale keys differ`);
    for (const key of zhKeys) {
      if (!key.trim()) report(`${app}/${file}: empty translation key`);
      if (typeof zh[key] !== 'string' || typeof en[key] !== 'string') {
        report(`${app}/${file}:${key}: translation must be text`);
        continue;
      }
      if (placeholders(zh[key]) !== placeholders(en[key])) report(`${app}/${file}:${key}: parameters differ`);
      translated.set(`${file.slice(0, -5)}:${key}`, true);
    }
  }
  let legacyCalls = 0;
  let hardcodedUi = 0;
  for (const file of walk(sourceRoot)) {
    if (file.includes(`${path.sep}i18n${path.sep}`)) continue;
    const relative = path.relative(root, file).replaceAll('\\', '/');
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    let localLegacy = 0;
    let localUi = 0;
    let localNamespace = null;
    function findLocalNamespace(node) {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)
          && node.name.text === 'l' && node.initializer) {
        function visitInitializer(child) {
          if (ts.isPropertyAssignment(child) && child.name.getText(source) === 'ns'
              && ts.isStringLiteral(child.initializer)) {
            localNamespace = child.initializer.text;
          }
          ts.forEachChild(child, visitInitializer);
        }
        visitInitializer(node.initializer);
      }
      ts.forEachChild(node, findLocalNamespace);
    }
    findLocalNamespace(source);
    function visit(node) {
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
          && file.endsWith('.tsx')
          && (relative.startsWith('staff-admin/src/pages/')
            || relative.startsWith('public-web/src/features/'))
          && ts.isIdentifier(node.left) && node.left.text === 'locale'
          && ts.isStringLiteral(node.right)
          && ['en', 'zh-CN'].includes(node.right.text)) {
        report(`${relative}: page-level language branch needs a translation key`);
      }
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
          && /^use[A-Z].*Text$/.test(node.expression.text)) localLegacy += 1;
      if (ts.isJsxText(node) && /[\p{L}]/u.test(node.text.trim())) localUi += 1;
      if (process.argv.includes('--details') && ts.isJsxText(node) && /[\p{L}]/u.test(node.text.trim())) {
        console.log(`${relative}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}: ${node.text.trim().replace(/\s+/g, ' ')}`);
      }
      if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)
          && ['title', 'placeholder', 'aria-label', 'alt'].includes(node.name.text)
          && /[\p{L}]/u.test(node.initializer.text)) localUi += 1;
      if (process.argv.includes('--details') && ts.isJsxAttribute(node) && node.initializer
          && ts.isStringLiteral(node.initializer)
          && ['title', 'placeholder', 'aria-label', 'alt'].includes(node.name.text)
          && /[\p{L}]/u.test(node.initializer.text)) {
        console.log(`${relative}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}: ${node.name.text}=${node.initializer.text}`);
      }
      if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)
          && ['label', 'title', 'placeholder', 'description', 'emptyText', 'errorMessage'].includes(node.name.text)
          && ts.isStringLiteral(node.initializer)
          && /[\p{L}]/u.test(node.initializer.text)) localUi += 1;
      if (process.argv.includes('--details') && ts.isPropertyAssignment(node)
          && ts.isIdentifier(node.name)
          && ['label', 'title', 'placeholder', 'description', 'emptyText', 'errorMessage'].includes(node.name.text)
          && ts.isStringLiteral(node.initializer)
          && /[\p{L}]/u.test(node.initializer.text)) {
        console.log(`${relative}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}: ${node.name.text}=${node.initializer.text}`);
      }
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
          && node.expression.text === 't' && node.arguments.length
          && ts.isStringLiteral(node.arguments[0])) {
        const key = node.arguments[0].text;
        if (/^(nav|auth|common|home)\./.test(key) && !translated.has(`common:${key}`)) {
          report(`${relative}: missing common translation ${key}`);
        }
      }
      if (localNamespace && ts.isCallExpression(node) && ts.isIdentifier(node.expression)
          && node.expression.text === 'l' && ts.isStringLiteral(node.arguments[0])) {
        const key = node.arguments[0].text;
        if (!translated.has(`${localNamespace}:${key}`)) {
          report(`${relative}: missing translation ${localNamespace}:${key}`);
        }
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
          && ts.isIdentifier(node.expression.expression)
          && node.expression.expression.text === 'i18next'
          && node.expression.name.text === 't'
          && ts.isStringLiteral(node.arguments[0])) {
        const key = node.arguments[0].text;
        const options = node.arguments[1];
        const namespace = options && ts.isObjectLiteralExpression(options)
          ? options.properties.find((property) => ts.isPropertyAssignment(property)
              && property.name.getText(source) === 'ns')
          : null;
        const scope = namespace && ts.isPropertyAssignment(namespace)
          && ts.isStringLiteral(namespace.initializer)
          ? namespace.initializer.text : 'common';
        if (!translated.has(`${scope}:${key}`)) {
          report(`${relative}: missing translation ${scope}:${key}`);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    current[relative] = { legacyCalls: localLegacy, hardcodedUi: localUi };
    legacyCalls += localLegacy;
    hardcodedUi += localUi;
    if (!updateBaseline) {
      const prior = baseline[relative] || { legacyCalls: 0, hardcodedUi: 0 };
      if (localLegacy > prior.legacyCalls) report(`${relative}: new legacy translation calls`);
      if (localUi > prior.hardcodedUi) report(`${relative}: new hardcoded UI literals`);
    }
  }
  console.log(`${app}: ${translated.size} paired keys; ${legacyCalls} tracked legacy helper calls; ${hardcodedUi} tracked UI literals`);
}

if (updateBaseline) fs.writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
if (errors) process.exitCode = 1;
