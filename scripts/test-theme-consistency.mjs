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
for (const token of ['#0D1420', '#121B29', '#182638', '#2B3A4D']) {
  assert.ok(theme.includes(token), `Learning Portal dark theme is missing ${token}`);
}

const dashboard = fs.readFileSync(new URL('../src/components/dashboard/DashboardView.tsx', import.meta.url), 'utf8');
assert.ok(dashboard.includes('fni-annual-soul-target-card'), 'Annual soul-winning target card has a dedicated contrast scope.');
assert.match(theme, /#root \.fni-annual-soul-target-card[\s\S]*background: #FDF8E8 !important[\s\S]*color: #142842 !important/);
assert.match(theme, /html\.dark #root \.fni-annual-soul-target-card[\s\S]*background: #121B29 !important[\s\S]*color: #F1F5F9 !important/);
assert.match(theme, /\.fni-an-target-card[\s\S]*color: #142842 !important/);
assert.match(theme, /html\.dark #root \.fni-analytics-stitch-page \.fni-an-target-card[\s\S]*color: #F1F5F9 !important/);
assert.ok(theme.includes('html.dark #root :is(.fni-app-shell,.fni-admin-stitch-shell,.fni-tutor-stitch-shell,.fni-learning-stitch)'), 'Dark palette must cover all authenticated portal shells.');
assert.ok(theme.includes('html.dark #root :is(.mobile-bottom-nav,.fni-tutor-mobile-nav,.fni-learning-mobile-nav)'), 'Dark palette must cover all mobile navigation variants.');
assert.ok(theme.includes('html.dark #root :is([data-status="pending"],.is-pending,.fni-pending-card'), 'Dark palette must cover pending/action cards.');
const contrast = fs.readFileSync(new URL('../src/components/layout/fniContrastReadability.css', import.meta.url), 'utf8');
assert.ok(contrast.includes('html.dark #root .fni-vision-soul-target-card .fni-vision-target-total'), 'Splash soul target number must remain off-white on its blue gradient.');
assert.ok(contrast.includes('html.dark #root .fni-auth-portal[data-auth-view="tutor-signup"] .fni-auth-card form > button[type="submit"]'), 'Tutor signup submit action must use readable off-white text in dark mode.');
assert.ok(contrast.includes('[class*="bg-blue-600"]') && contrast.includes('[class*="bg-emerald-600"]'), 'Dark-mode blue and green action surfaces must force readable off-white foregrounds.');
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
assert.ok(theme.includes('html.dark #root :is(.fni-app-shell,.fni-admin-stitch-shell,.fni-tutor-stitch-shell,.fni-learning-stitch)'), 'Dark palette must cover all authenticated portal shells.');
assert.ok(theme.includes('html.dark #root :is(.mobile-bottom-nav,.fni-tutor-mobile-nav,.fni-learning-mobile-nav)'), 'Dark palette must cover all mobile navigation variants.');
assert.ok(theme.includes('html.dark #root :is([data-status="pending"],.is-pending,.fni-pending-card'), 'Dark palette must cover pending/action cards.');
