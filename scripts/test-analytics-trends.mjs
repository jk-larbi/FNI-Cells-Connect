import fs from 'node:fs';
import assert from 'node:assert/strict';

const dashboard = fs.readFileSync(new URL('../src/components/admin/AnalyticsStitchDashboard.tsx', import.meta.url), 'utf8');
const styles = fs.readFileSync(new URL('../src/components/admin/analyticsStitchDashboard.css', import.meta.url), 'utf8');

assert.match(dashboard, /const trendBars = React\.useMemo/);
assert.match(dashboard, /chartData\.slice\(-8\)/);
assert.match(dashboard, /const trendDeltaSummary = React\.useMemo/);
assert.match(dashboard, /setSelectedTrendSlotIdx/);
assert.match(dashboard, /fni-an-trends-card/);
assert.match(dashboard, /Awaiting returns/);
assert.match(dashboard, /if \(previous <= 0\)/, 'Do not report a misleading percentage when the previous period is zero.');
assert.doesNotMatch(dashboard, /chartData\.filter\(\(row: any\) => \(Number\(row\[chartValueKey\]\)/, 'Keep zero-value recorded periods in comparisons.');
assert.match(styles, /grid-template-columns:repeat\(8,minmax\(0,1fr\)\)/);
assert.match(styles, /#0D1420|#121B29/);
assert.match(styles, /#E5B85C/);
assert.match(styles, /@media\(max-width:760px\)/);

console.log('Ministry Analytics interactive trends regression checks passed.');


const analytics = fs.readFileSync(new URL('../src/services/analyticsService.ts', import.meta.url), 'utf8');
assert.match(analytics, /currentWeekStart\.setUTCDate/);
assert.match(analytics, /nextWeekStart\.setUTCDate/);
assert.match(analytics, /report\.meetingDate\.slice\(0, 10\)/);
assert.match(analytics, /cell\.firebase_id/);
assert.match(analytics, /submittedCurrentWeekCellIds/);
assert.match(analytics, /meetingDay >= currentWeekStart \|\| meetingDay >= nextWeekStart/);
