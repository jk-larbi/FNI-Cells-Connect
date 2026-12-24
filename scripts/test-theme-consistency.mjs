import fs from 'node:fs';
import assert from 'node:assert/strict';
// CI regression coverage for the all-screen theme selector cleanup.

const main = fs.readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
const theme = fs.readFileSync(new URL('../src/components/layout/fniAllScreensThemeConsistency.css', import.meta.url), 'utf8');
const navigationTheme = fs.readFileSync(new URL('../src/components/layout/fniNavigationRedesign.css', import.meta.url), 'utf8');
const hub = fs.readFileSync(new URL('../src/components/layout/SectionHub.tsx', import.meta.url), 'utf8');
const layout = fs.readFileSync(new URL('../src/components/layout/AppLayout.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const more = fs.readFileSync(new URL('../src/components/layout/MoreSettingsView.tsx', import.meta.url), 'utf8');
const designTokens = fs.readFileSync(new URL('../src/styles/design-tokens.css', import.meta.url), 'utf8');
const tailwind = fs.readFileSync(new URL('../tailwind.config.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

assert.match(html, /family=Inter:wght@400;500;600;700;800/);
assert.match(tailwind, /'page-title': \['var\(--type-page-title\)'/);
assert.match(tailwind, /'section-title': \['var\(--type-section-title\)'/);
assert.match(designTokens, /--font-sans: Inter,/);
assert.match(designTokens, /--input-border: #64748b/);
assert.match(designTokens, /--input-border: #718096/);
assert.match(designTokens, /#root :not\(\.material-symbols-outlined\)/);
assert.match(designTokens, /min-height: 2\.75rem/);
assert.match(designTokens, /mobile-bottom-nav button\[aria-current="page"\] > span:not\(:first-child\)[\s\S]*color: #f3e7b0 !important/);
assert.match(designTokens, /html:not\(\.dark\) #root \.fni-tutor-dashboard > \.fni-tutor-sanctuary-header[\s\S]*background: var\(--fni-brand-navy\) !important/);
assert.match(designTokens, /html\.dark #root \.fni-tutor-dashboard > \.fni-tutor-sanctuary-header[\s\S]*background: var\(--card\) !important/);
assert.match(designTokens, /mobile-bottom-nav button:not\(\[aria-current="page"\]\)[\s\S]*color: var\(--muted-foreground\) !important/);
assert.match(designTokens, /html:not\(\.dark\) #root \.fni-vision-soul-target-card[\s\S]*-webkit-text-fill-color: currentColor !important/);
assert.match(designTokens, /html\.dark #root \.fni-ministry-vision[\s\S]*background: var\(--background\) !important/);
assert.match(designTokens, /html\.dark #root \.fni-ministry-vision \.fni-vision-proceed-button[\s\S]*color: var\(--primary-foreground\) !important/);
assert.match(designTokens, /prefers-reduced-motion/);

const token = (name, block) => {
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(match, `Missing ${name} color token.`);
  return match[1];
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
const lightTokens = designTokens.split(':root.dark')[0];
const darkTokens = designTokens.split(':root.dark')[1];
for (const [themeName, block] of [['light', lightTokens], ['dark', darkTokens]]) {
  const background = token('--background', block);
  const surface = token('--surface', block);
  for (const name of ['--foreground', '--muted-foreground', '--success', '--warning', '--destructive']) {
    assert.ok(contrast(token(name, block), surface) >= 4.5, `${themeName} ${name} text must meet WCAG AA on surfaces.`);
  }
  assert.ok(contrast(token('--primary-foreground', block), token('--primary', block)) >= 4.5, `${themeName} primary action must meet WCAG AA.`);
  assert.ok(contrast(token('--accent-foreground', block), token('--accent', block)) >= 4.5, `${themeName} accent action must meet WCAG AA.`);
  assert.ok(contrast(token('--input-border', block), background) >= 3, `${themeName} form boundaries must meet the 3:1 UI contrast target.`);
}

assert.ok(main.indexOf("import './components/layout/fniAllScreensThemeConsistency.css'") > main.indexOf("import './components/layout/fniDarkModeOverrides.css'"),
  'The shared consistency layer must load after the earlier theme overrides.');
assert.ok(main.indexOf("import './components/layout/fniNavigationRedesign.css'") > main.indexOf("import './components/layout/fniDarkModeFinal.css'"),
  'The navigation redesign palette must load after the existing theme layers.');
assert.ok(main.indexOf("import './components/layout/fniGlobalContrastOverrides.css'") > main.indexOf("import './components/layout/fniNavigationRedesign.css'"),
  'Final semantic contrast repairs must load after legacy and navigation theme overrides.');
for (const token of ['#111b21', '#0b141a', '#202c33', '#e9edef', '#aebac1', '#005c4b', '#00a884', '#34434b']) {
  assert.ok(navigationTheme.toLowerCase().includes(token), `Missing navigation design token: ${token}`);
}
assert.match(navigationTheme, /html\.dark #root \.fni-navigation-sidebar/);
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
assert.doesNotMatch(darkOverrides, /\.fni-tutor-sanctuary-header\s+\[class\*="blur-"\]/);

// Keep quoted class-attribute values literal, and escape hashes in direct utility selectors.
for (const [name, css] of [['src/index.css', legacyCss], ['fniDarkModeOverrides.css', darkOverrides]]) {
  assert.doesNotMatch(css, /\[class(?:\*|~)=["'][^"']*\\[\[\]]/,
    `${name} contains an unnecessary escaped bracket inside a class attribute value.`);
  assert.doesNotMatch(css, /\.(?:bg|text|border)-\\\[#(?:[0-9A-Fa-f]{3,8})\\\]/,
    `${name} contains a malformed Tailwind arbitrary-colour class selector.`);
}

// Admin mobile navigation must expose exactly Home, Cells, Reports and Comms.
const navStart = layout.search(/\{\(isAdmin\s*\?\s*\[/);
const navEnd = layout.indexOf(').map(item =>', navStart);
const adminMobileNav = navStart >= 0 && navEnd > navStart ? layout.slice(navStart, navEnd) : '';
assert.ok(adminMobileNav.includes("label: 'Home'"), 'Admin mobile navigation uses Home as its first item.');
assert.ok(adminMobileNav.includes("label: 'Cells'") && adminMobileNav.includes("label: 'Reports'") && adminMobileNav.includes("label: 'Comms'"), 'Admin mobile navigation retains Cells, Reports and Comms.');
assert.ok(!adminMobileNav.includes("label: 'More'"), 'More is not duplicated in the Admin bottom navigation.');
assert.match(layout, /grid-cols-4/, 'Admin mobile navigation uses a four-column grid.');
assert.match(fs.readFileSync(new URL('../src/components/layout/Sidebar.tsx', import.meta.url), 'utf8'), /label: 'Administration'/, 'Administration remains available in the sidebar drawer.');
assert.match(theme, /FNI Learning Portal — unified midnight-navy surfaces/);
for (const selector of ['.fni-learning-workspace', '.fni-learning-topbar', '.fni-learning-sidebar', '.fni-learning-mobile-nav', '.fni-learning-stitch']) {
  assert.ok(theme.includes(selector), `Learning Portal dark theme covers ${selector}`);
}
for (const token of ['#0D1420', '#121B29', '#182638', '#2B3A4D']) {
  assert.ok(theme.includes(token), `Learning Portal dark theme is missing ${token}`);
}

const dashboard = fs.readFileSync(new URL('../src/components/dashboard/DashboardView.tsx', import.meta.url), 'utf8');
assert.ok(dashboard.includes('fni-annual-soul-target-card'), 'Annual soul-winning target card has a dedicated contrast scope.');
assert.match(theme, /#root \.fni-annual-soul-target-card[\s\S]*background: #FDF8E8 !important[\s\S]*color: #142842 !important/);
assert.match(theme, /html\.dark #root \.fni-annual-soul-target-card[\s\S]*background: #121B29 !important[\s\S]*color: #F1F5F9 !important/);
assert.match(theme, /\.fni-an-target-card[\s\S]*color: #142842 !important/);
assert.match(theme, /html\.dark #root \.fni-analytics-stitch-page \.fni-an-target-card[\s\S]*color: #F1F5F9 !important/);

const vision = fs.readFileSync(new URL('../src/components/landing/MinistryVisionView.tsx', import.meta.url), 'utf8');
assert.ok(vision.includes('fni-vision-soul-target-card'), 'Pre-login ministry soul target card has a dedicated contrast scope.');
for (const selector of ['fni-vision-target-total', 'fni-vision-target-won', 'fni-vision-target-remaining', 'fni-vision-target-sources']) {
  assert.ok(vision.includes(selector), `Pre-login soul target marks the ${selector} text for explicit contrast.`);
}
assert.match(theme, /#root \.fni-vision-soul-target-card[\s\S]*background: linear-gradient\(135deg, #142B4A 0%, #203D63 100%\) !important/);
assert.match(theme, /#root \.fni-vision-soul-target-card \.fni-vision-target-total[\s\S]*color: #F8FAFC !important/);
assert.match(theme, /html\.dark #root \.fni-vision-soul-target-card[\s\S]*color: #F8FAFC !important/);



const authView = fs.readFileSync(new URL('../src/components/auth/AuthView.tsx', import.meta.url), 'utf8');
assert.match(authView, /fni-auth-portal/);
assert.match(authView, /data-auth-view=\{currentView\}/);
assert.match(theme, /\.fni-auth-portal[\s\S]*overflow-y: auto !important/);
assert.match(theme, /\.fni-signup-prompt-action span[\s\S]*color: #FFFFFF !important/);
assert.match(theme, /\.fni-auth-card > div:first-child > button span[\s\S]*visibility: visible !important/);
assert.match(theme, /html:has\(#root \.fni-auth-portal\)/);

console.log('FNI all-screen theme consistency regression checks passed.');


// Light palette regression: the reference palette is scoped to both portals
// and cannot alter dark mode or role-specific navigation/layout.
const lightPalette = [
  '#F4F6F9', '#FFFFFF', '#FDFBF5', '#EBF0F6', '#0A2540',
  '#7A8C9E', '#C2A375', '#B57322', '#9CA3AF', '#FF7A00', '#EAECEF'
];
for (const token of lightPalette) {
  assert.ok(theme.includes(token), 'Shared light palette is missing ' + token + '.');
}
assert.ok(theme.includes('html:not(.dark) #root :is(.fni-admin-stitch-shell,.fni-tutor-stitch-shell)'), 'Light overrides must target the actual Admin and Tutor portal shells in light mode.');
assert.ok(theme.includes('html:not(.dark) #root :is(.fni-admin-stitch-shell,.fni-tutor-stitch-shell) :is(.fni-glass-sidebar,.fni-tutor-stitch-sidebar)'), 'Both role sidebars must use the light palette.');
assert.ok(theme.includes('html:not(.dark) #root :is(.fni-admin-stitch-shell,.fni-tutor-stitch-shell) :is(.mobile-bottom-nav,.fni-tutor-mobile-nav)'), 'Both role bottom navigation bars must use the light palette.');
assert.ok(theme.includes('html:not(.dark) #root :is(.fni-admin-stitch-shell,.fni-tutor-stitch-shell) :is(.fni-glass-card,.fni-glass-panel'), 'Shared portal cards must use the light palette.');


// Dark palette regression: the supplied slate system applies to every portal
// without touching the light-mode-only selectors or collapsing role layouts.
for (const token of ['#0F172A','#1E293B','#1C2538','#334155','#F8FAFC','#94A3B8','#D4B58E','#F59E0B','#64748B','#FF5A00']) {
  assert.ok(theme.includes(token), 'Shared dark palette is missing ' + token + '.');
}
assert.match(theme, /html\.dark #root :is\(\.fni-app-shell,\.fni-admin-stitch-shell,\.fni-tutor-stitch-shell,\.fni-learning-stitch\)/);
assert.match(theme, /html\.dark #root :is\(\.mobile-bottom-nav,\.fni-tutor-mobile-nav,\.fni-learning-mobile-nav\)[\s\S]*background: #0F172A !important/);
assert.match(theme, /html\.dark #root :is\(\[data-status="pending"\],[\s\S]*background: #1C2538 !important/);
