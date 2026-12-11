import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const layout = read('../src/components/layout/AppLayout.tsx');
const styles = read('../src/index.css');
const messagingView = read('../src/components/communication/MessagingView.tsx');
const messagingService = read('../src/services/messagingService.ts');

assert.match(layout, /className={`mobile-bottom-nav/, 'the shared mobile bottom navigation must remain mounted in the authenticated app layout.');
assert.match(layout, /<Icon className="h-5 w-5 shrink-0" \/>/, 'each mobile navigation item must render its Lucide icon.');
assert.match(styles, /mobile-bottom-nav > button > span:first-child > svg[\s\S]*?display: block !important;[\s\S]*?visibility: visible !important;[\s\S]*?stroke: currentColor !important;/, 'mobile navigation SVGs must have explicit visible dimensions and a visible stroke.');
assert.match(styles, /html\.dark #root \.fni-app-shell \.mobile-bottom-nav > button[\s\S]*?color: #A8B6C8;/, 'inactive navigation icons must remain readable in dark mode.');
assert.match(styles, /html\.dark #root \.fni-app-shell \.mobile-bottom-nav > button\[aria-current="page"\][\s\S]*?color: #D9BD7B;/, 'the active navigation icon must use the FNI gold accent in dark mode.');
assert.match(layout, /viewportState\.isKeyboardVisible \|\| \(isMobileChatOpen && effectiveTab === 'messages'\) \|\| \(activeSession && !isCallMinimized\)/, 'the tab bar must still yield space to the keyboard, full-screen chat, and active full-screen calls.');
assert.match(messagingView, /MessagingService\.getCommunityMessages\(viewerId\)/, 'the Communication Hub must load persisted community messages through MessagingService.');
assert.match(messagingService, /SupabaseService\.getCommunityMessagesSince\(catchupAfter\)/, 'the Communication Hub must reconcile real Supabase messages after reconnect.');
console.log('Mobile bottom-navigation icon visibility and live Communication Hub regression checks passed.');
