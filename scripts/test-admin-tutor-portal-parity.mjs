import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const appLayout = read('../src/components/layout/AppLayout.tsx');
const sidebar = read('../src/components/layout/Sidebar.tsx');
const more = read('../src/components/layout/MoreSettingsView.tsx');
const indexCss = read('../src/index.css');
const designSystem = read('../src/components/layout/fniDesignSystem.css');
const navigationCss = read('../src/components/layout/fniNavigationRedesign.css');

assert.match(appLayout, /fni-app-shell fni-portal-stitch-shell/, 'Admin and Tutor must share the same portal shell styling hook.');
assert.match(indexCss, /\.fni-portal-stitch-shell\s*\{/, 'Shared Stitch base styles must target the common portal shell.');
assert.match(indexCss, /\.dark \.fni-portal-stitch-shell/, 'The common portal shell must retain dark-mode styling.');
assert.doesNotMatch(designSystem, /Tutor mobile drawer — professional ivory\/navy treatment/, 'Tutor-only light drawer styling must not remain.');
assert.match(navigationCss, /\.fni-navigation-sidebar/, 'The redesigned sidebar typography must be shared by both roles.');
assert.doesNotMatch(navigationCss, /\.fni-tutor-stitch-sidebar/, 'Navigation typography must not be tutor-only.');

for (const title of [
  'Ministry settings',
  'Security & access',
  'Audit trail',
  'Help & support',
]) {
  assert.ok(more.includes("title: '" + title + "'"), 'Admin More must include ' + title + '.');
}

for (const title of [
  'Cell leaders',
  'Cell location history',
  'Cell activity history',
  'Evangelism',
  'Contacts & follow-ups',
  'Offering ledger',
  'Teaching materials',
  'Calls & meetings',
  'Calls',
  'Analytics',
  'Quizzes',
  'Messaging',
  'Review reports',
  'Report history',
  'Reporting deadlines',
  'Learning Portal',
  'Notifications',
]) {
  assert.ok(!more.includes("title: '" + title + "'"), 'Admin More must not duplicate hamburger navigation item ' + title + '.');
}

assert.match(navigationCss, /\.fni-navigation-item-active/, 'Sidebar navigation must keep a readable active item style.');
assert.match(navigationCss, /html\.dark #root \.fni-navigation-item-active/, 'Sidebar active styling must remain readable in dark mode.');
const iconTheme = read('../src/components/layout/fniAllScreensThemeConsistency.css');
assert.ok(iconTheme.includes('html.dark #root .fni-admin-stitch-shell .fni-glass-sidebar svg'), 'Admin dark-mode navigation icons must remain visible.');
assert.ok(!iconTheme.includes('html.dark #root :is(.fni-glass-sidebar,.fni-tutor-stitch-sidebar,.fni-more-settings) svg') && !iconTheme.includes('html.dark #root :is(.fni-glass-sidebar,.fni-tutor-stitch-sidebar) button svg'), 'Admin icon overrides must not alter Tutor portal styling.');


assert.match(sidebar, /label="Profile"/, 'The sidebar must expose the profile destination in Account navigation.');
assert.match(sidebar, /label="Settings"/, 'The sidebar must expose settings in Account navigation.');
assert.match(appLayout, /onOpenAccountSettings=\{\(\) => \{ setAccountSettingsInitialSection\('menu'\); setIsAccountSettingsOpen\(true\); \}\}/, 'The sidebar must use the existing account settings entry point.');
assert.match(appLayout, /effectiveTab === 'cell-activity-history' && \(\s*<CellActivityHistoryView/, 'Admin must be able to open the shared cell activity history view.');
assert.match(sidebar, /\['more-hub', 'cell-activity-history', 'location-sharing'\]\.includes\(currentTab\)/, 'Administration must remain highlighted while its nested destination is open.');
assert.match(sidebar, /id: 'learning-portal', label: 'Learning'.*name="school"/, 'Admin hamburger navigation must expose the Learning Portal directly.');
assert.match(appLayout, /isLearningTab && \(\s*<LearningPortalView/, 'The hamburger Learning Portal destination must render the shared Learning Portal view.');

console.log('Admin/Tutor portal parity and More navigation checks passed.');
