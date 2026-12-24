import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tokensCss = read('../src/styles/design-tokens.css');
const token = (name, block) => {
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(match, `Missing ${name} token.`);
  return match[1].toLowerCase();
};
const luminance = hex => {
  const channels = hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
};
const contrast = (first, second) => {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};
const light = tokensCss.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1];
const dark = tokensCss.match(/:root\.dark\s*\{([\s\S]*?)\n\}/)?.[1];
assert.ok(light && dark, 'Both light and dark semantic token sets must exist.');

const requiredTokens = [
  ['--background', '#f7f9fa'],
  ['--foreground', '#111b21'],
  ['--card', '#ffffff'],
  ['--card-foreground', '#111b21'],
  ['--muted-foreground', '#52636b'],
  ['--primary', '#008069'],
  ['--border', '#d8e0e3'],
];
for (const [name, value] of requiredTokens) {
  assert.equal(token(name, light), value, `Light ${name} must match the approved palette.`);
}
for (const [name, value] of [
  ['--background', '#0b141a'],
  ['--navigation', '#111b21'],
  ['--card', '#202c33'],
  ['--foreground', '#e9edef'],
  ['--muted-foreground', '#c1cdd3'],
  ['--primary', '#00a884'],
  ['--border', '#34434b'],
]) {
  assert.equal(token(name, dark), value, `Dark ${name} must match the approved palette.`);
}

for (const [themeName, block] of [['light', light], ['dark', dark]]) {
  const surfaces = ['--background', '--surface', '--surface-secondary', '--card', '--popover'];
  for (const surfaceName of surfaces) {
    const surface = token(surfaceName, block);
    for (const textName of ['--foreground', '--muted-foreground']) {
      assert.ok(
        contrast(token(textName, block), surface) >= 4.5,
        `${themeName} ${textName} must meet WCAG AA on ${surfaceName}.`,
      );
    }
  }

  const surface = token('--card', block);
  for (const statusName of ['--success', '--warning', '--destructive']) {
    assert.ok(
      contrast(token(statusName, block), surface) >= 4.5,
      `${themeName} ${statusName} must meet WCAG AA on cards.`,
    );
  }
  for (const [foregroundName, backgroundName] of [
    ['--primary-foreground', '--primary'],
    ['--accent-foreground', '--accent'],
  ]) {
    assert.ok(
      contrast(token(foregroundName, block), token(backgroundName, block)) >= 4.5,
      `${themeName} action foregrounds must meet WCAG AA.`,
    );
  }
  for (const surfaceName of ['--background', '--surface', '--card', '--input']) {
    assert.ok(
      contrast(token('--ui-boundary', block), token(surfaceName, block)) >= 3,
      `${themeName} interactive boundaries must meet the 3:1 UI contrast target.`,
    );
  }
}

const tailwind = read('../tailwind.config.js');
for (const color of [
  'background', 'foreground', 'surface', 'surface-secondary', 'card', 'card-foreground',
  'popover', 'popover-foreground', 'primary', 'primary-foreground', 'secondary',
  'secondary-foreground', 'muted', 'muted-foreground', 'accent', 'accent-foreground',
  'border', 'input', 'ring', 'success', 'warning', 'destructive',
]) {
  assert.ok(
    tailwind.includes(`${color}: 'var(--${color})'`) ||
      tailwind.includes(`'${color}': 'var(--${color})'`),
    `Tailwind must expose the ${color} token.`,
  );
}

const modal = read('../src/components/common/Modal.tsx');
assert.match(modal, /role="dialog"/);
assert.match(modal, /aria-modal="true"/);
assert.match(modal, /aria-labelledby=\{titleId\}/);
assert.match(modal, /bg-\[var\(--surface-secondary\)\]/);

const globalOverrides = read('../src/components/layout/fniGlobalContrastOverrides.css');
const notificationStyles = tokensCss.slice(tokensCss.indexOf('Final semantic surface contract'));
assert.match(notificationStyles, /\.fni-notification-center \.group\.relative\.rounded-2xl\.border[\s\S]*background-color: var\(--card\) !important/);
assert.match(notificationStyles, /\.fni-glass-card:has\(\.fni-notification-center\) > div:first-child[\s\S]*color: var\(--foreground\) !important/);
assert.match(notificationStyles, /\.fni-account-settings[\s\S]*color: var\(--card-foreground\) !important/);
assert.match(globalOverrides, /\.fni-account-settings \.fni-account-section-body[\s\S]*background-color: var\(--background\) !important/);

const tutorDashboard = read('../src/components/tutor/TutorDashboardView.tsx');
assert.match(tutorDashboard, /fni-word-of-week-card[\s\S]*bg-\[var\(--card\)\]/);
assert.match(tutorDashboard, /<strong className="mb-1 block font-bold text-\[var\(--foreground\)\]">Shepherd’s Encouragement:/);
assert.match(tutorDashboard, /flex w-full min-w-0 flex-col items-stretch gap-2\.5 md:w-auto/);
assert.match(tutorDashboard, /flex min-w-0 flex-col items-stretch gap-3\.5 sm:flex-row/);
assert.match(globalOverrides, /fni-word-of-week-card p[\s\S]*color: var\(--muted-foreground\) !important/);

const dashboard = read('../src/components/dashboard/DashboardView.tsx');
assert.match(dashboard, /fni-ministry-review-cta[\s\S]*w-full min-w-0/);
assert.match(dashboard, /fni-ministry-review-cta[\s\S]*bg-\[var\(--primary\)\]/);
assert.match(tokensCss, /@media \(max-width: 420px\)[\s\S]*\.fni-ministry-overview[\s\S]*max-width: 100%/);

console.log('FNI UI semantic theme, WCAG contrast, modal, notification and responsive regressions passed.');
