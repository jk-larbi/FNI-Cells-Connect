import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const dashboard = read('../src/components/dashboard/DashboardView.tsx');
const splash = read('../src/components/landing/MinistryVisionView.tsx');
const styles = read('../src/components/layout/fniAllScreensThemeConsistency.css');

assert.match(dashboard, /<ArrowRight className="h-\[18px\] w-\[18px\] (?:text-\[#C6A45A\]|shrink-0 text-current)"/, 'Ministry review action must use a real Lucide arrow instead of a text ligature');
assert.doesNotMatch(dashboard, /material-symbols-outlined[^\n]*>arrow_forward</, 'Ministry review must not render the literal arrow_forward fallback');
assert.match(splash, /fni-vision-proceed-button/, 'splash portal CTA must have a contrast-safe class');
assert.match(styles, /html\.dark #root \.fni-vision-proceed-button[\s\S]*?color: #FFFFFF !important/, 'splash CTA must retain white text in dark mode');
assert.match(styles, /html\.dark #root \.fni-ministry-review-cta[\s\S]*?color: #FFFFFF !important/, 'Ministry review CTA must retain readable white text in dark mode');
assert.match(styles, /html\.dark #root \.fni-auth-portal \.fni-auth-card form[\s\S]*?-webkit-text-fill-color: #F8FAFC !important/, 'signup fields must force readable text in dark mode');

console.log('FNI Ministry review icon, signup form and splash CTA visibility tests passed.');
