import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const service = read('../src/services/bibleBotService.ts');
const gateway = read('../src/components/communication/BibleBotGateway.tsx');
const messaging = read('../src/components/communication/MessagingView.tsx');

assert.match(service, /BIBLE_VERSIONS/);
assert.match(service, /'KJV'.*'WEB'.*'ASV'/s);
assert.match(service, /https:\/\/bible-api\.com/);
assert.match(service, /AbortSignal/);
assert.match(service, /function parseReference/);
assert.match(service, /BOOK_ALIASES/);
assert.match(service, /BIBLE_BOOKS/);
assert.match(service, /verses\.map/);
assert.doesNotMatch(service, /bolls\.life|\b(NKJV|ESV|NLT|AMP|MSG)\b/,
  'Only explicitly allowlisted translation IDs are enabled until API permissions are verified.');
assert.doesNotMatch(service, /first 10 verses shown|verses\.slice\(0,\s*10\)/,
  'Reader should not truncate chapter content to ten verses.');

assert.match(gateway, /FNI Bible/);
assert.match(gateway, /'read'\s*\|\s*'search'\s*\|\s*'saved'/);
assert.match(gateway, /Choose Bible book/);
assert.match(gateway, /Choose chapter/);
assert.match(gateway, /Bookmark/);
assert.match(gateway, /Highlight/);
assert.match(gateway, /Personal verse note/);
assert.match(gateway, /localStorage/);
assert.match(gateway, /fniBibleEnter/);
assert.match(gateway, /Send Scripture/);
assert.match(gateway, /AbortController/);
assert.match(gateway, /Insert/);
assert.match(messaging, /BibleBotGateway/);
assert.match(messaging, /BIBLE_BOT_MENTION_USER/);
assert.match(messaging, /BIBLE_BOT_ID/);
assert.match(messaging, /groupBibleBotOpen/);
assert.match(messaging, /isBibleBotOpen/);
assert.ok(messaging.includes('@(?:bible|fni'), 'Both chat composers should support the Bible Bot command.');

const versionSuffix = /^(.*?)(?:\s+|\(|\[|,)+(KJV|WEB|ASV)\)?\]?$/i;
assert.equal('John 3:16 KJV'.match(versionSuffix)?.[2].toUpperCase(), 'KJV');
assert.equal('Psalm 23:1-3 (WEB)'.match(versionSuffix)?.[2].toUpperCase(), 'WEB');
assert.equal('Romans 8:28 ASV'.match(versionSuffix)?.[2].toUpperCase(), 'ASV');

console.log('FNI Bible reader integration and safety checks passed.');
