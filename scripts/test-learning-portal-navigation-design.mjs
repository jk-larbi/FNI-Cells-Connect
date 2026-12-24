import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const sidebar = read('../src/components/layout/Sidebar.tsx');
const appLayout = read('../src/components/layout/AppLayout.tsx');
const portal = read('../src/components/learning/LearningPortalView.tsx');
const tutorOverview = read('../src/components/learning/LearningTutorOverview.tsx');
const design = read('../src/components/learning/learningPortalTutorDesign.css');
const adminSettings = read('../src/components/admin/AdminSettingsView.tsx');
const adminResponsive = read('../src/components/admin/adminSettingsResponsive.css');


assert.match(sidebar, /\{ id: 'cells-hub', label: 'Cells & Members'/, 'Admin Cells navigation must open the Cells landing page directly.');
assert.doesNotMatch(sidebar, /\{ id: 'cells-dropdown', label: 'Cells'/, 'Cells must not be declared as a dropdown.');
assert.doesNotMatch(sidebar, /cells-dropdown|isCellsExpanded|cellsSubItems/, 'Cells dropdown state and submenu implementation must be removed.');
assert.match(sidebar, /\{ id: 'my-cell' as AppNavTab, label: 'Cells & Members'/, 'Tutor navigation must use the same Cells & Members label.');
assert.match(appLayout, /\{ id: 'my-cell' as AppNavTab, label: 'Cells'/, 'Tutor mobile navigation must use the same Cells label.');
assert.match(portal, /learningPortalTutorDesign\.css/, 'The shared learning portal must load the tutor Stitch design.');
assert.match(portal, /fni-learning-progress-pill/, 'Tutor learning progress must be visible in the portal header.');
assert.match(tutorOverview, /Your learning spaces/, 'Tutor overview must expose direct learning section cards.');
assert.match(design, /@media\(max-width:1023px\)/, 'Learning portal must include mobile-specific layout rules.');
assert.match(design, /html\.dark/, 'Learning portal must support dark mode.');
assert.match(design, /@media screen and \(max-width: 767px\)/, 'Learning portal must explicitly support portrait phone widths.');
assert.match(design, /grid-template-columns: minmax\(0, 1fr\)/, 'Learning content must collapse to a single column on narrow screens.');
assert.match(adminSettings, /adminSettingsResponsive\.css/, 'Admin Settings must load its dedicated mobile layout.');
assert.match(adminResponsive, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/, 'Admin Settings tabs must fit the phone width without desktop-style scrolling.');


console.log('Learning portal redesign and direct Cells navigation checks passed.');

assert.match(design, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/, 'All learning destinations must be visible in a two-column mobile navigation grid.');
assert.match(design, /overflow: visible !important/, 'Mobile learning navigation must not clip its section links.');
assert.match(portal, /data-learning-section=\{sec\.id\}/, 'Mobile learning navigation must expose a stable section identifier.');
assert.match(portal, /fni-learning-mobile-nav-discussions/, 'Questions & Discussions must have a dedicated mobile navigation class.');
assert.match(design, /grid-column: 1 \/ -1 !important/, 'Questions & Discussions must occupy a visible full-width mobile row.');
assert.match(portal, /const mobileSections = \[\s*\.\.\.sections\.filter\(sec => sec\.id === 'discussions'\)/, 'Questions & Discussions must be the first mobile learning destination.');
assert.match(portal, /mobileSections\.map\(sec =>/, 'The mobile navigation must render the prioritized mobile section order.');
assert.match(design, /data-learning-section="discussions"/, 'The Questions & Discussions navigation item must be explicitly targeted on mobile.');
assert.match(sidebar, /alt="Forerunners Network International"[\s\S]*?object-cover/, 'The official FNI logo must fill the sidebar brand mark.');
assert.match(read('../src/components/calling/ActiveVideoCallModal.tsx'), /flipCamera\(\)/, 'Direct video calls must expose front/rear camera switching.');
