import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const view = read('../src/components/communication/MessagingView.tsx');
const css = read('../src/index.css');

assert.match(view, /fni-private-chat-header/, 'private chat must expose its Stitch header styling hook');
assert.match(view, /fni-private-chat-stream/, 'private chat must expose its Stitch message stream styling hook');
assert.match(view, /fni-private-chat-composer/, 'private chat must expose its Stitch composer styling hook');
assert.match(view, /fni-private-chat-input/, 'private chat input must expose its Stitch styling hook');
assert.match(view, /fni-private-attachment-sheet/, 'private chat must expose the Stitch attachment sheet');
assert.ok(view.includes('Photos & videos'), 'attachment sheet must separate photo/video selection from documents and audio');
assert.match(view, /stagedFilePreviews/, 'staged image attachments must render local previews');
assert.ok(view.includes('URL.revokeObjectURL'), 'staged image preview URLs must be cleaned up');
assert.match(view, /fni-private-reply-banner/, 'private chat reply banner must use its Stitch layout hook');
assert.match(view, /fni-private-reply-preview/, 'replied-to messages must use a consistent preview card');
assert.match(view, /fni-private-voice-recorder/, 'voice recording controls must expose an accessible status region');
assert.ok(css.includes('.fni-private-attachment-sheet'), 'attachment sheet must have responsive Stitch styling');
assert.ok(css.includes('.fni-staged-attachment'), 'staged attachment previews must have consistent styling');
assert.ok(css.includes('html.dark .fni-messages-stitch .fni-private-reply-banner'), 'reply banner must remain readable in dark mode');
assert.ok(css.includes('html.dark .fni-messages-stitch .fni-private-voice-recorder'), 'voice recording status must remain readable in dark mode');

assert.match(css, /\.fni-private-chat-stream \.fni-bubble-incoming/, 'incoming private messages must use the light Stitch bubble treatment');
assert.match(css, /html\.dark \.fni-messages-stitch \.fni-private-chat-stream \.fni-bubble-incoming/, 'incoming private messages must remain readable in dark mode');

console.log('Private chat Stitch layout and light/dark contrast regression checks passed.');
