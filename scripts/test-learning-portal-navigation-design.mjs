import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const sidebar = read('../src/components/layout/Sidebar.tsx');
const appLayout = read('../src/components/layout/AppLayout.tsx');
const portal = read('../src/components/learning/LearningPortalView.tsx');
const tutorOverview = read('../src/components/learning/LearningTutorOverview.tsx');
const design = read('../src/components/learning/learningPortalTutorDesign.css');

assert.match(sidebar, /\{ id: 'cells-hub', label: 'Cells'/, 'Admin Cells navigation must open the Cells landing page directly.');
assert.doesNotMatch(sidebar, /\{ id: 'cells-dropdown', label: 'Cells'/, 'Cells must not be declared as a dropdown.');
assert.doesNotMatch(sidebar, /cells-dropdown|isCellsExpanded|cellsSubItems/, 'Cells dropdown state and submenu implementation must be removed.');
assert.match(sidebar, /\{ id: 'my-cell' as AppNavTab, label: 'Cells'/, 'Tutor navigation must use the same Cells label.');
assert.match(appLayout, /\{ id: 'my-cell' as AppNavTab, label: 'Cells'/, 'Tutor mobile navigation must use the same Cells label.');
assert.match(portal, /learningPortalTutorDesign\.css/, 'The shared learning portal must load the tutor Stitch design.');
assert.match(portal, /fni-learning-progress-pill/, 'Tutor learning progress must be visible in the portal header.');
assert.match(tutorOverview, /Your learning spaces/, 'Tutor overview must expose direct learning section cards.');
assert.match(design, /@media\(max-width:1023px\)/, 'Learning portal must include mobile-specific layout rules.');
assert.match(design, /html\.dark/, 'Learning portal must support dark mode.');
assert.match(design, /overflow-x:auto/, 'Mobile learning section tabs must remain horizontally scrollable.');

console.log('Learning portal redesign and direct Cells navigation checks passed.');
