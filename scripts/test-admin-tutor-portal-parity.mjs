import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const appLayout = read('../src/components/layout/AppLayout.tsx');
const sidebar = read('../src/components/layout/Sidebar.tsx');
const more = read('../src/components/layout/MoreSettingsView.tsx');
const indexCss = read('../src/index.css');
const designSystem = read('../src/components/layout/fniDesignSystem.css');
const navigationCss = read('../src/components/layout/fniTutorNavigationReadability.css');

assert.match(appLayout, /fni-app-shell fni-portal-stitch-shell/, 'Admin and Tutor must share the same portal shell styling hook.');
assert.match(indexCss, /\.fni-portal-stitch-shell\s*\{/, 'Shared Stitch base styles must target the common portal shell.');
assert.match(indexCss, /\.dark \.fni-portal-stitch-shell/, 'The common portal shell must retain dark-mode styling.');
assert.doesNotMatch(designSystem, /Tutor mobile drawer — professional ivory\/navy treatment/, 'Tutor-only light drawer styling must not remain.');
assert.match(navigationCss, /\.fni-glass-sidebar nav > button/, 'Sidebar typography must be shared by both roles.');
assert.doesNotMatch(navigationCss, /\.fni-tutor-stitch-sidebar/, 'Navigation typography must not be tutor-only.');

for (const title of [
  'Ministry settings',
  'Security & access',
  'Audit trail',
  'Account & profile',
  'Help & support',
  'Analytics',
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
  'Review reports',
  'Report history',
  'Reporting deadlines',
  'Learning Portal',
  'Notifications',
]) {
  assert.ok(!more.includes("title: '" + title + "'"), 'Admin More must not duplicate hamburger navigation item ' + title + '.');
}

assert.match(navigationCss, /\.fni-glass-sidebar nav > button/, 'Sidebar navigation must keep shared readable icon styling.');
const iconTheme = read('../src/components/layout/fniAllScreensThemeConsistency.css');
assert.ok(iconTheme.includes('html.dark #root .fni-admin-stitch-shell .fni-glass-sidebar svg'), 'Admin dark-mode navigation icons must remain visible.');
assert.ok(!iconTheme.includes('html.dark #root :is(.fni-glass-sidebar,.fni-tutor-stitch-sidebar,.fni-more-settings) svg') && !iconTheme.includes('html.dark #root :is(.fni-glass-sidebar,.fni-tutor-stitch-sidebar) button svg'), 'Admin icon overrides must not alter Tutor portal styling.');


assert.match(more, /onOpenAccountSettings/, 'Admin More must expose the account/profile destination.');
assert.match(appLayout, /onOpenAccountSettings=\{\(\) => \{ setAccountSettingsInitialSection\('menu'\); setIsAccountSettingsOpen\(true\); \}\}/, 'More must open the same account settings entry point as the sidebar.');
assert.match(appLayout, /effectiveTab === 'cell-activity-history' && \(\s*<CellActivityHistoryView/, 'Admin must be able to open the shared cell activity history view.');
assert.match(sidebar, /currentTab === 'cell-activity-history'/, 'More must remain highlighted while cell activity history is open.');
assert.match(sidebar, /id: 'learning-portal', label: 'Learning Portal'.*name="school"/, 'Admin hamburger navigation must expose the Learning Portal directly.');
assert.match(appLayout, /isLearningTab && \(\s*<LearningPortalView/, 'The hamburger Learning Portal destination must render the shared Learning Portal view.');

console.log('Admin/Tutor portal parity and More navigation checks passed.');
