import fs from 'node:fs';
import assert from 'node:assert/strict';

const main = fs.readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
const theme = fs.readFileSync(new URL('../src/components/layout/fniAllScreensThemeConsistency.css', import.meta.url), 'utf8');
const hub = fs.readFileSync(new URL('../src/components/layout/SectionHub.tsx', import.meta.url), 'utf8');
const more = fs.readFileSync(new URL('../src/components/layout/MoreSettingsView.tsx', import.meta.url), 'utf8');

assert.ok(main.indexOf("import './components/layout/fniAllScreensThemeConsistency.css'") > main.indexOf("import './components/layout/fniDarkModeOverrides.css'"),
  'The shared consistency layer must load after the earlier theme overrides.');
for (const token of ['#0D1420', '#121B29', '#182638', '#2B3A4D', '#F1F5F9', '#A8B6C8', '#8BB5DC', '#E5B85C']) {
  assert.ok(theme.includes(token), `Missing required FNI theme token: ${token}`);
}
for (const selector of ['.fni-app-shell', '.fni-admin-stitch-shell', '.fni-tutor-stitch-shell', '.fni-section-hub-header', '.fni-section-hub-card', '.fni-more-action']) {
  assert.ok(theme.includes(selector), `Missing all-screen theme selector: ${selector}`);
}
assert.match(hub, /fni-section-hub-header/);
assert.match(hub, /fni-section-hub-card/);
assert.match(more, /fni-more-action/);
assert.match(theme, /@media \(max-width: 767px\)/);
assert.match(theme, /prefers-reduced-motion|overflow-x: clip/);

const legacyCss = fs.readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const darkOverrides = fs.readFileSync(new URL('../src/components/layout/fniDarkModeOverrides.css', import.meta.url), 'utf8');

// CSS attribute values are strings: square brackets inside them must not be escaped.
// Direct Tailwind class selectors must escape the hex hash as well as the brackets.
for (const [name, css] of [['src/index.css', legacyCss], ['fniDarkModeOverrides.css', darkOverrides]]) {
  assert.doesNotMatch(css, /\\[class(?:\\*|~)=["'][^"']*\\\\[\\[\\]]/,
    `${name} contains an unnecessary escaped bracket inside a class attribute value.`);
  assert.doesNotMatch(css, /\\.(?:bg|text|border)-\\\\\\[\\#(?:[0-9A-Fa-f]{3,8})\\\\\\]/,
    `${name} contains a malformed Tailwind arbitrary-colour class selector.`);
}

console.log('FNI all-screen theme consistency regression checks passed.');
