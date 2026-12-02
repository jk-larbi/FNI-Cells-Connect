import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const service = read('../src/services/bibleBotService.ts');
const gateway = read('../src/components/communication/BibleBotGateway.tsx');
const messaging = read('../src/components/communication/MessagingView.tsx');
const learning = read('../src/components/learning/LearningPortalView.tsx');
const css = read('../src/index.css');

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

assert.match(gateway, /FNI Bible Bot/);
assert.ok(gateway.includes("role:'user'|'bot'"));
assert.match(gateway, /Bible assistant · Online/);
assert.match(gateway, /Bible Bot is typing/);
assert.match(gateway, /QUICK_REQUESTS/);
assert.match(gateway, /Send to chat/);
assert.match(gateway, /Insert in message/);
assert.match(gateway, /lookupScripture\(query, version\)/);
assert.match(gateway, /fni-bible-chat-enter/);
assert.match(gateway, /fni-bible-typing/);
assert.match(gateway, /BIBLE_VERSIONS/);

assert.match(messaging, /BibleBotGateway/);
assert.match(messaging, /BIBLE_BOT_MENTION_USER/);
assert.match(messaging, /BIBLE_BOT_ID/);
assert.match(messaging, /groupBibleBotOpen/);
assert.match(messaging, /isBibleBotOpen/);
assert.ok(messaging.includes('@(?:bible|fni'), 'Both chat composers should support the Bible Bot command.');

assert.match(learning, /LEARNING/);
assert.match(learning, /MY PROGRESS/);
assert.match(learning, /RESOURCES/);
assert.match(learning, /fni-learning-mobile-group-grid/);
assert.match(learning, /Questions & Discussions/);
assert.match(css, /\.fni-learning-mobile-group/);
assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(css, /-webkit-line-clamp:2/);

const versionSuffix = /^(.*?)(?:\s+|\(|\[|,)+(KJV|WEB|ASV)\)?\]?$/i;
assert.equal('John 3:16 KJV'.match(versionSuffix)?.[2].toUpperCase(), 'KJV');
assert.equal('Psalm 23:1-3 (WEB)'.match(versionSuffix)?.[2].toUpperCase(), 'WEB');
assert.equal('Romans 8:28 ASV'.match(versionSuffix)?.[2].toUpperCase(), 'ASV');

console.log('FNI Telegram-style Bible Bot and mobile Learning Hub checks passed.');
