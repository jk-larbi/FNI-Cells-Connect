import fs from 'node:fs';
import assert from 'node:assert/strict';
// CI regression coverage for the all-screen theme selector cleanup.

const main = fs.readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
const theme = fs.readFileSync(new URL('../src/components/layout/fniAllScreensThemeConsistency.css', import.meta.url), 'utf8');
const hub = fs.readFileSync(new URL('../src/components/layout/SectionHub.tsx', import.meta.url), 'utf8');
const layout = fs.readFileSync(new URL('../src/components/layout/AppLayout.tsx', import.meta.url), 'utf8');
const more = fs.readFileSync(new URL('../src/components/layout/MoreSettingsView.tsx', import.meta.url), 'utf8');

assert.ok(main.indexOf("import './components/layout/fniAllScreensThemeConsistency.css'") > main.indexOf("import './components/layout/fniDarkModeOverrides.css'"),
  'The shared consistency layer must load after the earlier theme overrides.');
for (const token of ['var(--fni-background)', 'var(--fni-surface-low)', 'var(--fni-surface)', 'var(--fni-border)', 'var(--fni-on-background)', 'var(--fni-secondary-text)', 'var(--fni-primary)', 'var(--fni-secondary)']) {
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

// Keep quoted class-attribute values literal, and escape hashes in direct utility selectors.
for (const [name, css] of [['src/index.css', legacyCss], ['fniDarkModeOverrides.css', darkOverrides]]) {
  assert.doesNotMatch(css, /\[class(?:\*|~)=["'][^"']*\\[\[\]]/,
    `${name} contains an unnecessary escaped bracket inside a class attribute value.`);
  assert.doesNotMatch(css, /\.(?:bg|text|border)-\\\[#(?:[0-9A-Fa-f]{3,8})\\\]/,
    `${name} contains a malformed Tailwind arbitrary-colour class selector.`);
}

// Admin mobile navigation must expose exactly Home, Cells, Reports and Comms.
const navStart = layout.indexOf('{(isAdmin\n          ? [');
const navEnd = layout.indexOf(').map(item =>', navStart);
const adminMobileNav = navStart >= 0 && navEnd > navStart ? layout.slice(navStart, navEnd) : '';
assert.ok(adminMobileNav.includes("label: 'Home'"), 'Admin mobile navigation uses Home as its first item.');
assert.ok(adminMobileNav.includes("label: 'Cells'") && adminMobileNav.includes("label: 'Reports'") && adminMobileNav.includes("label: 'Comms'"), 'Admin mobile navigation retains Cells, Reports and Comms.');
assert.ok(!adminMobileNav.includes("label: 'More'"), 'More is not duplicated in the Admin bottom navigation.');
assert.match(layout, /grid-cols-4/, 'Admin mobile navigation uses a four-column grid.');
assert.match(fs.readFileSync(new URL('../src/components/layout/Sidebar.tsx', import.meta.url), 'utf8'), /label: 'More'/, 'More remains available in the sidebar drawer.');
assert.match(theme, /FNI Learning Portal — unified midnight-navy surfaces/);
for (const selector of ['.fni-learning-workspace', '.fni-learning-topbar', '.fni-learning-sidebar', '.fni-learning-mobile-nav', '.fni-learning-stitch']) {
  assert.ok(theme.includes(selector), `Learning Portal dark theme covers ${selector}`);
}
for (const token of ['var(--fni-background)', 'var(--fni-surface-low)', 'var(--fni-surface)', 'var(--fni-border)']) {
  assert.ok(theme.includes(token), `Learning Portal dark theme is missing ${token}`);
}

const dashboard = fs.readFileSync(new URL('../src/components/dashboard/DashboardView.tsx', import.meta.url), 'utf8');
assert.ok(dashboard.includes('fni-annual-soul-target-card'), 'Annual soul-winning target card has a dedicated contrast scope.');
assert.match(theme, /#root \.fni-annual-soul-target-card[\s\S]*background: var\(--fni-warning-container\) !important[\s\S]*color: var\(--fni-on-warning-container\) !important/);
assert.match(theme, /html\.dark #root \.fni-annual-soul-target-card[\s\S]*background: var\(--fni-warning-container\) !important[\s\S]*color: var\(--fni-on-warning-container\) !important/);
assert.match(theme, /\.fni-an-target-card[\s\S]*color: var\(--fni-on-warning-container\) !important/);
assert.match(theme, /html\.dark #root \.fni-analytics-stitch-page \.fni-an-target-card[\s\S]*color: var\(--fni-on-warning-container\) !important/);

const vision = fs.readFileSync(new URL('../src/components/landing/MinistryVisionView.tsx', import.meta.url), 'utf8');
assert.ok(vision.includes('fni-vision-soul-target-card'), 'Pre-login ministry soul target card has a dedicated contrast scope.');
for (const selector of ['fni-vision-target-total', 'fni-vision-target-won', 'fni-vision-target-remaining', 'fni-vision-target-sources']) {
  assert.ok(vision.includes(selector), `Pre-login soul target marks the ${selector} text for explicit contrast.`);
}
assert.match(theme, /#root \.fni-vision-soul-target-card[\s\S]*background: var\(--fni-primary-container\) !important/);
assert.match(theme, /\.fni-vision-soul-target-card[\s\S]*color: var\(--fni-on-primary-container\) !important/);
assert.match(theme, /html\.dark #root \.fni-vision-soul-target-card[\s\S]*color: var\(--fni-on-primary-container\) !important/);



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


// Semantic theme contract and WCAG AA checks for core foreground/surface pairs.
const designSystem = fs.readFileSync(new URL('../src/components/layout/fniDesignSystem.css', import.meta.url), 'utf8');
const themeContext = fs.readFileSync(new URL('../src/context/ThemeContext.tsx', import.meta.url), 'utf8');
function tokenBlock(selector) {
  const start = designSystem.indexOf(selector);
  const end = designSystem.indexOf('}', start);
  assert.ok(start >= 0 && end > start, 'Theme token block exists: ' + selector);
  return designSystem.slice(start, end + 1);
}
function tokensFrom(block) {
  return Object.fromEntries([...block.matchAll(/--([a-zA-Z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)].map(match => [match[1], match[2]]));
}
function luminance(hex) {
  const values = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
}
function contrast(foreground, background) {
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const light = tokensFrom(tokenBlock(':root {'));
const dark = tokensFrom(tokenBlock('html.dark {'));
const requiredSemanticTokens = ['fni-background','fni-on-background','fni-surface','fni-on-surface','fni-on-primary','fni-secondary-text','fni-disabled-text','fni-disabled-surface','fni-error-text','fni-error-surface','fni-placeholder','fni-bubble-outgoing','fni-on-bubble-outgoing','fni-bubble-incoming','fni-on-bubble-incoming','fni-input-surface','fni-warning-container','fni-on-warning-container','fni-primary-container','fni-on-primary-container'];
assert.notEqual(light['fni-surface'], light['fni-background'], 'light cards must remain distinct from the page canvas');
assert.notEqual(dark['fni-surface'], dark['fni-background'], 'dark cards must use charcoal surfaces rather than the page canvas');
assert.notEqual(dark['fni-surface'], '#000000', 'dark surfaces must not use pure black');
for (const [mode, palette] of [['light', light], ['dark', dark]]) {
  for (const token of requiredSemanticTokens) assert.ok(palette[token], mode + ' theme is missing --' + token);
  const pairs = [
    ['fni-on-background','fni-background'], ['fni-on-surface','fni-surface'],
    ['fni-secondary-text','fni-surface'], ['fni-placeholder','fni-input-surface'],
    ['fni-on-primary','fni-primary'], ['fni-on-bubble-outgoing','fni-bubble-outgoing'],
    ['fni-on-bubble-incoming','fni-bubble-incoming'], ['fni-disabled-text','fni-disabled-surface'], ['fni-error-text','fni-error-surface'],
    ['fni-on-warning-container','fni-warning-container'], ['fni-on-primary-container','fni-primary-container'],
  ];
  for (const [foreground, background] of pairs) {
    const ratio = contrast(palette[foreground], palette[background]);
    assert.ok(ratio >= 4.5, mode + ' theme ' + foreground + ' on ' + background + ' fails WCAG AA: ' + ratio.toFixed(2));
  }
}
assert.match(themeContext, /useLayoutEffect\(\(\) => \{[\s\S]*document\.documentElement\.classList\.toggle/, 'Theme class must update before paint to avoid a theme flash');
const finalTheme = fs.readFileSync(new URL('../src/components/layout/fniSemanticThemeEnforcement.css', import.meta.url), 'utf8');
const portalTheme = fs.readFileSync(new URL('../src/components/layout/portalDarkTheme.css', import.meta.url), 'utf8');
const darkOverrideTheme = fs.readFileSync(new URL('../src/components/layout/fniDarkModeOverrides.css', import.meta.url), 'utf8');
const nativePlugin = fs.readFileSync(new URL('../native/android/FniAndroidPlugin.java', import.meta.url), 'utf8');
assert.ok(main.indexOf("fniSemanticThemeEnforcement.css") > main.indexOf("fniAdminAllScreensReportsLanguage.css"), 'Semantic enforcement must load after every feature stylesheet.');
assert.match(finalTheme, /color: var\(--fni-on-surface\) !important/);
assert.match(finalTheme, /color: var\(--fni-secondary-text\) !important/);
assert.match(portalTheme, /--portal-night-ink: var\(--fni-on-surface\)/);
assert.match(darkOverrideTheme, /--fni-surface: #1C2636/);
assert.match(themeContext, /Capacitor\.getPlatform\(\) === 'android'/);
assert.match(themeContext, /FniAndroid\.setSystemBars/);
assert.match(nativePlugin, /public void setSystemBars\(PluginCall call\)/);
assert.match(nativePlugin, /setAppearanceLightStatusBars\(darkStatusIcons\)/);
assert.match(nativePlugin, /setAppearanceLightNavigationBars\(darkNavigationIcons\)/);
console.log('FNI semantic theme tokens and core WCAG AA contrast pairs passed.');


// Warm charcoal / restrained-gold redesign must be the final effective dark palette.
for (const token of ['--fni-primary: #D5B56D','--fni-background: #141719','--fni-surface: #202528','--fni-secondary-text: #BDBAB2','--fni-bubble-outgoing: #3C3425']) {
  assert.ok(finalTheme.includes(token), 'Dark redesign is missing ' + token);
}
assert.match(finalTheme, /html\\.dark #root :is\\(\\.fni-glass-sidebar[\\s\\S]*background: var\\(--fni-sidebar\\)/);
assert.match(finalTheme, /Legacy navy fills become a restrained gold action/);
assert.match(finalTheme, /Chat uses warm charcoal incoming bubbles and a subtle bronze outgoing tint/);
console.log('FNI warm charcoal dark-mode redesign regression checks passed.');
