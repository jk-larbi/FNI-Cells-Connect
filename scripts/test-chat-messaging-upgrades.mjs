import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const view = read('../src/components/communication/MessagingView.tsx');
const media = read('../src/components/communication/TelegramMediaAttachment.tsx');
const css = read('../src/index.css');
const messaging = read('../src/services/messagingService.ts');
const supabase = read('../src/services/supabaseService.ts');
const types = read('../src/types/index.ts');
const notificationService = read('../src/services/notificationService.ts');
const emojiPicker = read('../src/components/communication/IosEmojiPicker.tsx');

assert.match(supabase, /supabase\.auth\.getUser\(\)/, 'chat uploads must use the authenticated storage owner');
assert.match(supabase, /return \{ name: file\.name \|\| safeName, path, mimeType, size: file\.size \}/, 'messages must store stable object paths');
assert.doesNotMatch(supabase, /path: signed/, 'new chat messages must not persist expiring signed URLs');
assert.match(supabase, /createSignedUrl\(objectPath, 60 \* 60 \* 24\)/, 'private media URLs must be refreshed for recipients');
assert.match(supabase, /pdf: 'application\/pdf'/, 'PDF uploads must receive a reliable MIME type when the picker omits one');
assert.match(supabase, /m4a: 'audio\/mp4'/, 'M4A audio uploads must receive a reliable MIME type');
assert.match(supabase, /Could not upload \$\{file\.name \|\| 'attachment'\}: \$\{detail\}/, 'storage failures must preserve the real upload error for the sender');
assert.match(supabase, /cacheControl: '3600'/, 'chat uploads must set stable cache metadata');
assert.match(view, /const queueChatAttachments = \(files: FileList \| null\)/, 'all private chat pickers must share one file-queue path');
assert.match(view, /queueChatAttachments\(e\.currentTarget\.files\)/, 'document and audio picker changes must stage selected files');
assert.match(view, /exceeds the 50 MB attachment limit/, 'oversized attachments must be rejected before sending');
assert.match(view, /\{sendError && \([\s\S]*?role="alert"/, 'attachment upload and send failures must be visible beside the composer');
assert.match(view, /const isMobileChatEnvironment = \(\): boolean/, 'private and group composers must share the mobile keyboard policy');
assert.match(view, /const handleGroupComposerKeyDown = \(event: React\.KeyboardEvent<HTMLTextAreaElement>\)[\s\S]*?isMobileChatEnvironment\(\) \|\| event\.shiftKey[\s\S]*?event\.preventDefault\(\)[\s\S]*?void send\(\)/, 'desktop group Enter must send while Shift+Enter and mobile Enter remain newlines');
assert.match(view, /onKeyDown=\{handleGroupComposerKeyDown\}/, 'group composer must apply the desktop/mobile keyboard policy');
assert.match(view, /textarea\.style\.height = `\$\{Math\.min\(Math\.max\(textarea\.scrollHeight, 24\), 128\)\}px`/, 'group composer must auto-grow with a bounded height');
assert.match(view, /onSelect=\{event => rememberGroupDraftSelection\(event\.currentTarget\)\}/, 'group composer must retain the caret range while its picker is open');
assert.match(view, /onSelect=\{event => rememberComposerSelection\(event\.currentTarget\)\}/, 'private composer must retain the caret range while its picker is open');
assert.match(view, /composerSelectionRef\.current = \{ start: newPos, end: newPos \}/, 'private emoji insertion must restore the cursor after the inserted emoji');
assert.match(view, /groupDraftSelectionRef\.current = \{ start: cursor, end: cursor \}/, 'group emoji insertion must restore the cursor after the inserted emoji');
assert.match(view, /const closeEmojiPicker = \(\) => \{[\s\S]*?textarea\.focus\(\{ preventScroll: true \}\)/, 'closing the private emoji picker must return focus without jumping the viewport');
assert.match(view, /const closeGroupPicker = \(\) => \{[\s\S]*?textarea\.focus\(\{ preventScroll: true \}\)/, 'closing the group emoji picker must return focus without jumping the viewport');
assert.match(view, /placeholder="Message"/, 'message composers must use the concise Message placeholder');
assert.match(view, /groupCameraInputRef[^>]*capture="environment"/, 'group chats must offer the native camera capture action');
assert.match(view, /onSelectEmoji=\{insertGroupEmoji\}/, 'group emoji insertion must use the existing searchable picker');
assert.match(view, /stickerCollections=\{\{ favorites: favoriteStickers, recent: recentStickers, custom: userCustomStickers \}\}/, 'group sticker picker must reuse the existing saved, recent and custom collections');
assert.match(view, /const encodeImageStickerMessage = \(imageUrl: string, label: string\)[\s\S]*?v2:/, 'new image sticker messages must safely encode URLs and labels');
assert.match(view, /const separator = isVersioned \? payload\.indexOf\(':'\) : payload\.lastIndexOf\(':'\)/, 'sticker rendering must parse new messages and legacy colon-delimited image URLs');
assert.match(view, /const sticker = parseStickerMessage\(message\.content\)[\s\S]*?sticker\?\.type === 'image'[\s\S]*?sticker\?\.type === 'emoji'/, 'group history must render both image and Unicode sticker messages');
const groupStickerHandlerStart = view.indexOf('const sendGroupSticker = async (sticker: CustomSticker) => {');
const groupStickerHandlerEnd = view.indexOf('const availableGroupStickers', groupStickerHandlerStart);
assert.ok(groupStickerHandlerStart >= 0 && groupStickerHandlerEnd > groupStickerHandlerStart, 'group stickers must have a dedicated send path');
const groupStickerHandler = view.slice(groupStickerHandlerStart, groupStickerHandlerEnd);
assert.match(groupStickerHandler, /MessagingService\.sendGroupChatMessage/, 'group stickers must use the existing group messaging service');
assert.doesNotMatch(groupStickerHandler, /setDraft\(/, 'sending a group sticker must not discard an unsent text draft');
assert.match(view, /Uploading \$\{sendingAttachmentCount\} attachment/, 'composer must announce attachment upload progress without inventing a percentage');
assert.match(emojiPicker, /selectedCategory === 'recents'/, 'emoji picker must retain its recent emoji category');

assert.match(media, /<video src=\{url\} controls playsInline/, 'videos must render inline with playback controls');
assert.match(media, /<audio ref=\{audioRef\} src=\{url\} preload="metadata"/, 'audio files must use the custom inline player source');
assert.match(media, /WAVEFORM_BARS\.map/, 'audio playback must show a Telegram-style waveform');
assert.match(media, /bg-\[#EAF3FB\]/, 'voice notes must use a high-contrast light surface in light mode');
assert.match(media, /Forward voice message/, 'voice notes must expose a visible forward action');
assert.match(view, /onForward=\{\(\) => \{\s*setForwardTargetMessage\(msg\);\s*setIsForwardModalOpen\(true\);/s, 'voice note forward action must open the existing forward flow');
assert.match(media, /audioRef\.current\.playbackRate = speed/, 'audio playback speed must be adjustable');
assert.match(media, /audio\.currentTime = ratio \* duration/, 'audio waveform must support seeking');
assert.match(media, /<img src=\{url\}/, 'photos must render inline');
assert.match(view, /onOpenImage=\{\(url, name\) => setImagePreview\(\{ url, name \}\)\}/, 'photos must open in a full-screen image viewer');
assert.match(view, /handleSaveAttachment = async/, 'attachments must have a save/share flow');
assert.match(view, /Filesystem\.writeFile/, 'native devices must prepare attachments for the system share sheet');
assert.match(view, /Share\.share\(/, 'native devices must expose Save to Photos/Gallery through the system share sheet');
assert.match(view, /navigator\.canShare\(\{ files: \[file\] \}\)/, 'web devices must use the native file share sheet when supported');
assert.match(view, /link\.download = safeName/, 'web devices must have a direct download fallback');
assert.match(view, /onContextMenu=\{e => e\.stopPropagation\(\)\}/, 'attachment controls must not trigger the message context menu');
assert.match(media, /setPreviewOpen\(true\)/, 'supported documents must open an in-app preview');
assert.match(media, /<iframe title=\{'PDF preview:/, 'PDF documents must render in an in-app preview');
assert.match(media, /aria-label=\{'Download ' \+ name\}/, 'documents must have a save action');
assert.match(media, /Save audio/, 'music and audio attachments must have an explicit save action');
assert.match(view, /Share a document/, 'the composer must offer a dedicated document picker');
assert.match(view, /Share audio/, 'the composer must offer a dedicated audio picker');
assert.match(view, /Attachment review strip/, 'staged files must be reviewable before sending');
assert.match(view, /formatAttachmentSize\(file\.size\)/, 'staged attachment review must show file sizes');
assert.match(view, /pauseVoiceRecording/, 'voice notes must support pausing');
assert.match(view, /resumeVoiceRecording/, 'voice notes must support resuming');
assert.match(view, /cancelVoiceRecording/, 'voice notes must support discarding a recording');
assert.match(media, /attachment\.size \/ 1024 \/ 1024/, 'document previews must show the stored file size');
assert.match(media, /extension\.slice\(0, 5\)/, 'document previews must identify the file format');
assert.match(media, /Download/, 'document previews must expose a save or share action');
assert.match(view, /groupStagedFiles/, 'group chats must support staged media before sending');
assert.match(view, /groupAttachmentInputRef\.current\?\.click\(\)/, 'group chat composer must expose an attachment picker');
assert.match(view, /MessagingService\.uploadChatAttachment\(currentUserId, file\)/, 'group chat attachments must use authenticated storage uploads');
assert.match(view, /attachments: uploadedAttachments/, 'group media must be attached to the persisted group message');
assert.match(view, /url=\{getAttachmentUrl\(att\)\}/, 'private and community media must resolve refreshed signed URLs');
assert.match(view, /item\.message_snapshot\?\.attachments[\s\S]*?<TelegramMediaAttachment/, 'Saved Messages must reuse the same media preview renderer');
assert.match(media, /application\/pdf|isPdf/, 'PDF files must be recognized for in-app preview');
assert.match(media, /onClick=\{seekAudio\}/, 'audio waveform must be interactive');
assert.match(view, /cycleAudioPlaybackRate/, 'voice notes must expose playback speed controls');
assert.match(view, /border-l-\[3px\] border-l-\[#C6A45A\]/, 'reply previews must use the Stitch gold accent');
assert.match(view, /dark:bg-\[#101d2b\]\/75/, 'reply previews must remain readable in dark mode');
assert.match(view, /text-slate-600 dark:text-slate-200/, 'reply preview content must use theme-aware contrast');
assert.match(view, /bg-\[#F5EDD9\] dark:bg-\[#253145\]/, 'pinned message banner must follow the Stitch secondary surface in both themes');
assert.match(view, /bg-\[#B18A3C\] dark:bg-\[#D9BD7B\]/, 'pinned message banner must use the Stitch gold accent');
assert.match(view, /text-\[#354454\] dark:text-\[#E8EDF5\]/, 'pinned message text must retain readable light and dark contrast');
assert.match(view, /audio\.playbackRate = audioPlaybackRate/, 'selected voice playback speed must be applied to audio playback');
assert.match(view, /\{audioPlaybackRate\}x/, 'voice note player must display the active playback speed');
assert.match(view, /voiceRecordingCancelledRef\.current/, 'discarding a voice note must prevent its upload');
assert.match(view, /onClick=\{e => e\.stopPropagation\(\)\}/, 'native media controls must not trigger message context menus');
assert.match(view, /accept="image\/\*,video\/\*,audio\/\*/, 'the attachment picker must accept audio and video');
assert.match(view, /const message: PrivateMessage = \{/, 'private Realtime rows must be mapped directly without a second fetch');
assert.match(view, /const message: CommunityMessage = \{/, 'community Realtime rows must be mapped directly without a second fetch');
assert.match(messaging, /Notifications are deliberately dispatched after the message commit/, 'private notifications must not block message send');
assert.match(messaging, /Keep chat delivery independent from push\/email notification latency/, 'community notifications must not block message send');
assert.match(messaging, /if \(!success\) throw new Error\('The message could not be deleted for everyone/, 'delete-for-everyone must report server failure');
assert.match(view, /The message could not be deleted\. Please try again\./, 'failed deletes must be reported and restored');
console.log('Chat media, realtime delivery, and deletion regression checks passed.');

const communityMessagingMigration = read('../supabase/migrations/20261120150000_community_message_author_delete_pin_and_tombstone_sync.sql');
assert.match(view, /deleteTargetMessage\.senderUid === currentUser\?\.id \|\| isAdmin/, 'message authors and admins must see the delete-for-everyone option');
assert.match(messaging, /getCommunityDeletedMessageIds\(\)/, 'community loads must refresh server deletion tombstones');
assert.match(messaging, /deletedMessageIds === null \? \[\]/, 'stale cache must not be merged if tombstones cannot be refreshed');
assert.doesNotMatch(messaging, /message\.isPinned \|\| \(createdAt > cutoff/, 'personal history clearing must also hide older pinned messages');
assert.match(messaging, /ConversationCacheService\.clearConversation\(viewerUid, 'community'\)/, 'community clear must clear only the current user cache');
assert.match(supabase, /rpc\('set_community_message_pin'/, 'community pinning must use the authoritative RPC');
assert.match(communityMessagingMigration, /drop function if exists public\.set_community_message_pin\(text, boolean\)/, 'obsolete two-argument pin overload must be removed');
assert.match(communityMessagingMigration, /drop index if exists public\.community_messages_one_pinned_idx/, 'community must support multiple pinned messages');
assert.match(communityMessagingMigration, /v_sender is distinct from v_uid/, 'authors must be checked independently from administrator permissions');
assert.match(messaging, /if \(forEveryone\) \{\s*console\.warn\('Community-wide clear was rejected by the server:/, 'a failed admin-only clear must not fall back to a broad client update');
console.log('Community author deletion, personal clear isolation, tombstone sync, and Telegram-style pin regression checks passed.');

assert.match(messaging, /isCommunityMessageVisibleForUser\(/, 'Realtime community updates must respect personal clear-history cutoffs');

const communityClearMigration = read('../supabase/migrations/20261120160000_community_chat_personal_and_admin_clear_rpc.sql');
assert.match(communityClearMigration, /if coalesce\(p_for_everyone, false\)/, 'community clear mode must be explicit');
assert.match(communityClearMigration, /Administrator permission required to clear community chat for everyone/, 'only administrators may clear community history for everyone');
assert.match(communityClearMigration, /insert into public\.community_chat_preferences \(user_id, cleared_at, updated_at\)/, 'personal clear must write only the current user preference');
assert.match(communityClearMigration, /grant execute on function public\.fni_clear_community_chat_history\(boolean\) to authenticated/, 'authenticated members must use the secured clear RPC');

const privatePinMigration = read('../supabase/migrations/20261120170000_private_message_participant_pin_rpc.sql');
assert.match(supabase, /rpc\('set_private_message_pin'/, 'private message pinning must use the authoritative participant RPC');
assert.doesNotMatch(supabase, /\.from\('private_messages'\)\s*\.update\(payload\)/, 'private message pinning must not rely on a client-side RLS update');
assert.match(privatePinMigration, /security definer/i, 'private pin RPC must safely bypass table RLS after validating participants');
assert.match(privatePinMigration, /v_profile_id is distinct from v_sender/, 'private pin RPC must validate sender participation');
assert.match(privatePinMigration, /v_profile_id is distinct from v_recipient/, 'private pin RPC must validate recipient participation');
assert.match(privatePinMigration, /return true;/, 'private pin RPC must return an explicit success result');
console.log('Private message participant pinning regression checks passed.');


// Real-time online status and durable last-seen regression checks.
const presenceMigration = read('../supabase/migrations/20261128110000_fni_chat_presence_and_last_seen.sql');
assert.match(presenceMigration, /create table if not exists public\.fni_user_presence/i, 'member presence must have a durable database table');
assert.match(presenceMigration, /enable row level security/i, 'presence records must be protected by RLS');
assert.match(presenceMigration, /p\.supabase_user_id = \(select auth\.uid\(\)\)/i, 'members may only write their own presence records');
assert.match(presenceMigration, /fni_authenticated_member_presence_read/i, 'authenticated active members must be able to receive presence events');
assert.match(presenceMigration, /fni_authenticated_member_presence_write/i, 'authenticated active members must be able to publish presence events');
assert.match(presenceMigration, /alter publication supabase_realtime add table public\.fni_user_presence/i, 'last-seen changes must be available through Realtime');
assert.match(view, /supabase\.channel\('fni-presence'/, 'chat must subscribe to the shared FNI presence channel');
assert.match(view, /presenceChannel\.track\(/, 'chat must publish the current member as online');
assert.match(view, /presenceChannel\.untrack\(/, 'chat must clear online presence when the app is backgrounded or closed');
assert.match(view, /presenceChannel\.presenceState\(\)/, 'chat must derive online members from the Realtime presence state');
assert.match(view, /from\('fni_user_presence'\)[\s\S]*?upsert\(/, 'chat must persist last-seen heartbeats');
assert.match(view, /setInterval\(\(\) => \{[\s\S]*?writeLastSeen\(\)/, 'chat must refresh last-seen while active');
assert.match(view, /visibilitychange/, 'chat must update availability when the app is backgrounded or resumed');
assert.match(view, /isOnline: onlineMemberIds\.has\(peer\.id\)/, 'direct contacts must use actual presence, not a hardcoded online flag');
assert.match(view, /const isOnline = onlineMemberIds\.has\(tutor\.id\)/, 'the tutor directory must use live presence rather than treating every active account as online');
assert.match(view, /formatMemberLastSeen\(memberLastSeen\[tutor\.id\]\)/, 'offline tutors must show their persisted last-seen timestamp');
assert.match(view, /formatMemberLastSeen\(activeContact\?\.lastSeenAt\)/, 'chat headers must display the stored last-seen time');
assert.match(view, /fni-messages-stitch/, 'FNI Messages must expose its Stitch conversation-list styling scope');
assert.match(view, /fni-messages-search-input/, 'FNI Messages search must retain its Stitch styling hook');
assert.match(view, /fni-messages-conversation-list/, 'FNI conversation rows must remain inside the styled live list');
console.log('FNI real-time online presence, last-seen and Stitch list regression checks passed.');

assert.match(view, /bg-\[#EDF5FC\] dark:bg-\[#1C2636\]/, 'group conversation header must use the Stitch light and dark surface tokens');
assert.match(view, /allMembers\.filter\(member => onlineMemberIds\.has\(member\.id\)\)\.length/, 'official group header must show live online members from the actual presence set');

assert.match(messaging, /createGroupChat\(input: CreateGroupChatInput\)/, 'group creation must call the authenticated group creation RPC');
assert.match(messaging, /getGroupChatCreationRequests\(\)/, 'admin group approval queue must load persisted creation requests');
assert.match(messaging, /reviewGroupChatCreationRequest\(/, 'admin group review must call the secure approval RPC');
assert.match(view, /group\.status === 'approved'/, 'member-created groups must remain pending until approved');
assert.match(view, /after administrator approval/, 'members must receive clear pending approval feedback');
const groupApprovalView = read('../src/components/admin/GroupChatRequestsView.tsx');
assert.match(groupApprovalView, /Approve group/, 'admin portal must expose group approval action');
assert.match(groupApprovalView, /Decline/, 'admin portal must expose group decline action');
const groupApprovalMigration = read('../supabase/migrations/20261128152147_group_chat_approval_workflow.sql');
assert.match(groupApprovalMigration, /group_chat_creation_requests/, 'group creation requests must persist in Supabase');
assert.match(groupApprovalMigration, /private\.is_fni_admin\(\)/, 'group request review must be restricted to ministry administrators');
assert.match(groupApprovalMigration, /REQUEST_GROUP_CHAT_APPROVAL/, 'group requests must be written to the audit trail');
assert.match(groupApprovalView, /Man of God \/ Ministry Overseer/, 'admin must be able to assign the ministry oversight recipient');
assert.match(messaging, /setGroupChatOverseerProfile\(/, 'oversight assignment must use the administrator-only RPC');
const oversightMigration = read('../supabase/migrations/20261128152538_group_chat_oversight_recipient.sql');
assert.match(oversightMigration, /group_chat_oversight_settings/, 'the ministry overseer selection must persist in Supabase');
assert.match(oversightMigration, /notify_group_chat_oversight_request/, 'new requests must notify the configured ministry overseer');
assert.match(view, /const createMemberGroup = async/, 'group creation form must submit through the persistent group service');
assert.match(view, /MessagingService\.createGroupChat\(/, 'new groups must be created through the authenticated RPC service');
assert.match(view, /memberIds: selectedGroupMemberIds/, 'group invitations must use selected active directory profile IDs');
assert.match(view, /fni-group-chat-created/, 'successful group creation must refresh the authenticated group list');
assert.match(view, /setSelectedChatId\(`group:\$\{group\.id\}`\)/, 'the creator must open the newly created group conversation');
assert.match(view, /Add Members/, 'the create-group form must provide the Stitch member-selection section');
assert.match(messaging, /from\('group_chat_messages'\)[\s\S]*?\.eq\('group_id', groupId\)/, 'group history must load from the persistent group message table');
assert.match(messaging, /sender_uid: senderUid/, 'group messages must be attributed to the authenticated sender');
assert.match(messaging, /subscribeToGroupChatMessages/, 'group messages must subscribe to Supabase Realtime updates');
assert.match(messaging, /fni-group-chat-\$\{groupId\}/, 'each group conversation must use its own realtime channel');

assert.match(messaging, /static async getMyGroupChats\(\): Promise<GroupChatSummary\[\]>/, 'group chat list must load for the authenticated member');
assert.match(messaging, /from\('group_chat_members'\)[\s\S]*?\.eq\('user_id', userId\)/, 'group list must be scoped to the signed-in member');
assert.match(messaging, /from\('group_chats'\)[\s\S]*?\.in\('id', groupIds\)/, 'group metadata must come from persisted group records');
assert.match(messaging, /member_count: membersByGroup\.get\(group\.id\)\?\.size \|\| 0/, 'group list must derive member counts from actual membership rows and default safely to zero');
assert.match(messaging, /member_count: membersByGroup\.get\(group\.id\)\?\.size/, 'group summary count must use distinct member identities');
assert.match(messaging, /last_message: latest\.get\(group\.id\)/, 'group list previews must use persisted latest messages');
console.log('Authenticated group chat discovery and live metadata regression checks passed.');

const groupConversationComponent = view.slice(view.indexOf('const GroupChatConversation: React.FC'), view.indexOf('export const MessagingView: React.FC'));
assert.match(groupConversationComponent, /onForward=\{\(\) => setForwardMessage\(message\)\}/, 'group voice notes must expose the direct forwarding action');
assert.match(view, /Member-created group conversations/, 'member-created groups must appear in the FNI Messages list');
assert.match(view, /selectedGroupChat \? \(/, 'opening a group must render its dedicated conversation screen');
assert.match(groupConversationComponent, /MessagingService\.getGroupChatMessages\(group\.id,\s*100,\s*activeTopicKey\)/, 'group screen must load persisted message history for the selected topic');
assert.match(messaging, /getGroupChatSenderNames\(userIds: string\[\]\)/, 'group chat sender names must resolve from real member profiles');
assert.match(messaging, /getGroupChatMembers\(groupId: string\)/, 'group details must load the real member roster');
assert.match(messaging, /from\('group_chat_members'\)[\s\S]*?\.eq\('group_id', groupId\)/, 'group roster must come from actual membership records');
assert.match(messaging, /select\('id,full_name,role,cell_name,avatar_url'\)/, 'group roster must use the actual profile avatar field');
assert.match(messaging, /avatar_url/, 'group roster must use the actual profile avatar column');
assert.match(groupConversationComponent, /setMembersOpen\(true\)/, 'group header must open the member roster');
assert.match(groupConversationComponent, /Group members/, 'group conversation must display a member details panel');
assert.match(groupConversationComponent, /value=\{memberSearch\}/, 'group member directory must expose a controlled search field');
assert.match(groupConversationComponent, /filteredGroupMembers = useMemo/, 'member search must filter the actual group roster');
assert.match(groupConversationComponent, /Joined \{new Date\(member\.joined_at\)/, 'member directory must show the real membership join date');
assert.match(groupConversationComponent, /member\.full_name/, 'group roster must show real member names');
assert.match(groupConversationComponent, /member\.member_role/, 'group roster must distinguish owners and members');
assert.match(messaging, /manageGroupChatMember\(input:/, 'group member changes must use the management service');
assert.match(messaging, /rpc\('manage_fni_group_chat_member'/, 'member changes must be enforced by the Supabase management RPC');
assert.match(groupConversationComponent, /canManageGroupMembers = currentMemberRole === 'owner' \|\| currentMemberRole === 'moderator'/, 'only owners and moderators should see member management controls');
assert.match(groupConversationComponent, /Add member/, 'group owners and moderators must be able to add members');
assert.match(groupConversationComponent, /Make moderator/, 'group owners must be able to appoint moderators');
assert.match(groupConversationComponent, /manageGroupMember\('remove_member'/, 'authorized managers must be able to remove members');
assert.match(groupConversationComponent, /manageGroupMember\('set_role'/, 'group owners must be able to change moderator roles');
const groupMemberManagementMigration = read('../supabase/migrations/20261128155716_group_chat_member_management.sql');
const groupMemberManagementGuard = read('../supabase/migrations/20261128155732_group_chat_member_management_auth_guard.sql');
assert.match(groupMemberManagementMigration, /drop policy if exists group_members_insert_owner_or_self/, 'members must not be able to self-join arbitrary private groups');
assert.match(groupMemberManagementMigration, /drop policy if exists group_members_delete_owner_or_self/, 'membership removal must go through the authorized RPC');
assert.match(groupMemberManagementMigration, /revoke insert, update, delete on public\.group_chat_members from authenticated/, 'direct client writes to group membership must be revoked');
assert.match(groupMemberManagementMigration, /Only the group owner can appoint or remove moderators/, 'moderator appointment must be owner-only');
assert.match(groupMemberManagementMigration, /Moderators can only remove regular members/, 'moderators must not remove other moderators or owners');
assert.match(groupMemberManagementMigration, /Transfer group ownership before leaving this group/, 'group owners cannot leave and orphan a group');
assert.match(groupMemberManagementMigration, /revoke all on function public\.manage_fni_group_chat_member[\s\S]*?from public, anon/, 'the privileged RPC must not be executable by public or anonymous users');
assert.match(groupMemberManagementGuard, /v_actor_role is null or v_actor_role not in/, 'non-members must fail the manager authorization check');

assert.match(messaging, /\.in\('supabase_user_id', uniqueIds\)/, 'sender profile lookup must use authenticated Supabase user IDs');
assert.match(groupConversationComponent, /senderNames\[message\.sender_uid\] \|\| 'FNI Member'/, 'group messages must show profile names instead of truncated user IDs');
assert.doesNotMatch(groupConversationComponent, /Member · \$\{message\.sender_uid\.slice\(0, 8\)\}/, 'group messages must not expose truncated sender identifiers');
assert.match(groupConversationComponent, /subscribeToGroupChatMessages\(group\.id/, 'group screen must receive live Realtime updates');
assert.match(groupConversationComponent, /sendGroupChatMessage\(\{\s*groupId: group\.id,\s*topicKey: activeTopicKey,\s*content,[\s\S]*?replyTo: replySnapshot,\s*mentions: mentionsSnapshot,\s*\}\)/, 'group composer must persist the selected topic, reply metadata and mention recipients alongside optional attachments');
assert.match(groupConversationComponent, /supabase\.removeChannel\(channel\)/, 'group conversation must clean up its Realtime channel');
assert.match(groupConversationComponent, /onVoiceMeeting|onVideoMeeting/, 'group conversation header must expose meeting actions');
console.log('Stitch group conversation UI, persistent history, composer and Realtime regression checks passed.');

const folderModal = read('../src/components/communication/ChatFolderModal.tsx');
assert.match(folderModal, /type: 'community' \| 'direct' \| 'saved' \| 'group'/, 'custom chat folders must support member-created groups');
assert.match(view, /groupChats\]\);/, 'group list memo must refresh when authenticated memberships load');
assert.match(view, /c\.type === 'community' \|\| c\.type === 'group'/, 'group folder counts must include member-created groups');
console.log('Group chats are supported by custom folder filters and unread grouping.');

const groupChatInfoMigrationChecks = [
  /group_chats_update_owner/,
];
assert.match(messaging, /updateGroupChatDetails\(input:/, 'group information must use a dedicated service method');
assert.match(messaging, /\.from\('group_chats'\)[\s\S]*?\.update\(\{ name, description \}\)[\s\S]*?\.eq\('id', input\.groupId\)/, 'group details must persist to the real group chat record');
assert.match(view, /groupInfoOpen/, 'group conversations must expose a group information panel');
assert.match(view, /currentMemberRole !== 'owner'/, 'only group owners may edit group information');
assert.match(view, /MessagingService\.updateGroupChatDetails\(/, 'saving group information must persist through Supabase');
assert.match(view, /Group information/, 'the group details panel must be discoverable from the conversation header');
console.log('Group information, owner-only editing and persistent metadata regression checks passed.');

assert.match(messaging, /transferGroupChatOwnership\(input:/, 'group ownership transfer must be available through the messaging service');
assert.match(messaging, /transfer_fni_group_chat_ownership/, 'ownership transfer must call the secure Supabase RPC');
assert.match(view, /Transfer group ownership/, 'group information must expose ownership transfer to owners');
assert.match(view, /Confirm transfer/, 'ownership transfer must require an explicit confirmation step');
assert.match(view, /member\.member_role !== 'owner'/, 'ownership can only be transferred to another current group member');
assert.match(types, /group_chat_ownership_transferred/, 'ownership transfer notifications must be represented in the notification type');
console.log('Group ownership transfer service, owner-only UI, confirmation and notification regression checks passed.');


// Private group media gallery regression checks.
assert.match(view, /Group media/, 'group information must expose the shared media gallery');
assert.match(view, /groupMediaItems = useMemo/, 'gallery contents must be derived from persisted group message attachments');
assert.match(view, /getChatAttachmentUrl\(path\)/, 'private group media must resolve fresh signed URLs');
assert.match(view, /uploadGroupMedia = async/, 'group members must be able to upload shared media');
assert.match(view, /MessagingService\.uploadChatAttachment\(authUid, file\)/, 'group media uploads must use authenticated private chat storage');
assert.match(view, /MessagingService\.sendGroupChatMessage\([\s\S]*?attachments: \[attachment\]/, 'uploaded media must be attached to a persisted group message');
assert.match(view, /groupMediaFilter/, 'gallery must provide all, photos, videos and files filters');
assert.match(view, /accept=/, 'gallery picker must constrain uploads to supported media and documents');

assert.match(view, /groupImagePreview/, 'group gallery photos must open in an in-app full-screen preview');
const groupMediaStorageMigration = read('../supabase/migrations/20261128161846_group_chat_media_storage_access.sql');
assert.match(groupMediaStorageMigration, /bucket_id = 'fni-chat-media'/, 'group media must reuse the existing private chat bucket');
assert.match(groupMediaStorageMigration, /message\.attachments @> jsonb_build_array/, 'private media access must require a matching persisted group message attachment');
assert.match(groupMediaStorageMigration, /private\.is_group_member\(message\.group_id\)/, 'only current group members may resolve attached media');
console.log('Private group media gallery, upload, preview and member-only Storage access regression checks passed.');


// Group search regression checks.
assert.match(view, /Search messages, files or people/, 'group header must expose group search');
assert.match(view, /groupSearchResults = useMemo/, 'search results must derive from loaded group messages');
assert.match(view, /fileNames = \(message\.attachments \|\| \[\]\)\.map\(file => file\.name/, 'group search must include shared attachment names');
assert.match(view, /fni-group-message-\$\{message\.id\}/, 'group messages must expose stable scroll targets');
assert.match(view, /scrollIntoView\(\{ behavior: 'smooth', block: 'center' \}\)/, 'search results must jump to the original message');
assert.match(view, /latest \{messages\.length\} messages currently loaded/, 'search scope must be clear to members');


// Group pinned-message regression checks.
assert.match(messaging, /manageGroupChatPin\(input:/, 'group message pinning must be exposed through the messaging service');
assert.match(messaging, /rpc\('manage_fni_group_chat_pin'/, 'pin and unpin must be authorized by the Supabase RPC');
assert.match(groupConversationComponent, /pinnedGroupMessages = useMemo/, 'pinned banners must derive from persisted group message rows');
assert.match(groupConversationComponent, /Pinned messages/, 'group members must see a pinned-message banner');
assert.match(groupConversationComponent, /handleGroupPinToggle/, 'authorized group managers must be able to pin and unpin messages');
assert.match(groupConversationComponent, /canManageGroupMembers && !message\.deleted_at/, 'only owners and moderators may manage pins and deleted messages cannot be pinned');
assert.match(groupConversationComponent, /setJumpToGroupMessageId\(message\.id\)/, 'opening a pinned item must jump to the original message');
const groupMessagePinMigration = read('../supabase/migrations/20261128162950_group_chat_message_pins.sql');
assert.match(groupMessagePinMigration, /v_actor_role not in \('owner', 'moderator'\)/, 'database authorization must restrict pins to owners and moderators');
assert.match(groupMessagePinMigration, /for update/, 'pin changes must lock the target message');
assert.match(groupMessagePinMigration, /PIN_GROUP_CHAT_MESSAGE/, 'pin actions must be audited');
assert.match(groupMessagePinMigration, /revoke all on function public\.manage_fni_group_chat_pin[\s\S]*?from public, anon/, 'pin RPC must not be executable by public or anonymous users');
console.log('Group pinned-message banner, role-gated controls, Realtime persistence and audit regression checks passed.');

assert.match(messaging, /getPinnedGroupChatMessages\(groupId: string\)/, 'pinned messages must load independently of the latest message window');
assert.match(messaging, /\.eq\('is_pinned', true\)[\s\S]*?\.is\('deleted_at', null\)/, 'the pinned-message query must exclude unpinned and deleted messages');
assert.match(groupConversationComponent, /setPinnedMessages\(previous =>/, 'Realtime message changes must keep the pinned-message list synchronized');
assert.match(groupConversationComponent, /MessagingService\.getPinnedGroupChatMessages\(group\.id\)/, 'older pinned messages must load even outside the latest 100 messages');


// Group chat reaction regression checks.
assert.match(messaging, /toggleGroupChatReaction\(input:/, 'group reactions must use the messaging service');
assert.match(messaging, /rpc\('toggle_fni_group_chat_reaction'/, 'group reactions must be persisted by the atomic Supabase RPC');
assert.match(groupConversationComponent, /handleGroupReactionToggle/, 'members must be able to toggle group message reactions');
assert.match(groupConversationComponent, /reactionEntries = Object\.entries\(message\.reactions \|\| \{\}\)/, 'reaction chips must derive from persisted message reactions');
assert.match(groupConversationComponent, /groupMembers\.find\(member => member\.user_id === userId\)/, 'reaction chips must identify members who reacted');
assert.match(groupConversationComponent, /See who reacted with/, 'members must be able to open the full list of people behind a reaction');
assert.match(groupConversationComponent, /Reacted with \{reactionDetails\.emoji\}/, 'the reaction details panel must show the selected emoji and names');
assert.match(groupConversationComponent, /\['👍', '❤️', '🙏', '😂', '🎉', '🔥', '👏', '😍'\]/, 'the quick reaction picker must offer the supported emoji set');
assert.match(groupConversationComponent, /setMessages\(previous => previous\.map\(item => item\.id === message\.id \? updatedMessage : item\)\)/, 'a saved reaction must update the local message immediately');
assert.match(groupConversationComponent, /setMessages\(previous => \{[\s\S]*?return previous\.map\(item => item\.id === message\.id \? message : item\)/, 'Realtime message updates must refresh reactions across members');
assert.match(groupConversationComponent, /groupReactionError/, 'reaction failures must be visible to the member');
console.log('Group chat reaction persistence, member labels, quick picker and Realtime regression checks passed.');
const groupMessageReactionMigration = read('../supabase/migrations/20261128182132_group_chat_message_reactions.sql');
assert.match(groupMessageReactionMigration, /security definer[\s\S]*?if v_actor_uid is null/, 'the private reaction handler must verify an authenticated actor');
assert.match(groupMessageReactionMigration, /only members of this group can react/i, 'the database must verify group membership before accepting reactions');
assert.match(groupMessageReactionMigration, /for update/, 'reaction changes must lock the message to prevent lost concurrent updates');
assert.match(groupMessageReactionMigration, /security invoker/, 'the exposed RPC wrapper must run as security invoker');
assert.match(groupMessageReactionMigration, /revoke all on function public\.toggle_fni_group_chat_reaction[\s\S]*?from public, anon/, 'anonymous users must not execute the reaction RPC');
console.log('Group reaction RPC authorization, membership checks, row locking and grants regression checks passed.');



// Group threaded reply regression checks.
assert.match(messaging, /replyTo\?: MessageReply \| null/, 'the group message service must accept reply metadata');
assert.match(messaging, /reply_to: input\.replyTo \|\| null/, 'group replies must persist the original-message reference in Supabase');
assert.match(groupConversationComponent, /const \[replyToMessage, setReplyToMessage\] = useState<MessageReply \| null>/, 'the group composer must track the selected reply target');
assert.match(groupConversationComponent, /Replying to \{replyToMessage\.senderName\}/, 'the composer must preview the original sender before sending');
assert.match(groupConversationComponent, /replyTo: replySnapshot/, 'the send action must submit the reply reference with the message');
assert.match(groupConversationComponent, /message\.reply_to && <button/, 'reply messages must render a quoted original-message preview');
assert.match(groupConversationComponent, /Jump to original group message/, 'quoted previews must provide a jump-to-original action');
assert.match(groupConversationComponent, /aria-label="Reply to message"/, 'each group message must expose a reply action');
assert.match(groupConversationComponent, /aria-label="Cancel reply"/, 'members must be able to cancel a staged reply');
console.log('Group threaded replies, persisted reply metadata, quoted previews and jump navigation regression checks passed.');


// Group message editing and deletion regression checks.
const groupMessageManagementMigration = read('../supabase/migrations/20261128190354_group_chat_message_edit_and_delete.sql');
const groupMessageRpcWrapperMigration = read('../supabase/migrations/20261128190618_group_chat_message_rpc_invoker_wrapper.sql');
assert.match(messaging, /manageGroupChatMessage\(input:/, 'group message edits and deletes must use the shared messaging service');
assert.match(messaging, /rpc\('manage_fni_group_chat_message'/, 'group message management must call the secure database RPC');
assert.match(groupMessageManagementMigration, /security definer[\s\S]*?set search_path = public, private, pg_temp/i, 'the privileged group message RPC must use a fixed search path');
assert.match(groupMessageRpcWrapperMigration, /security invoker/i, 'the exposed group message RPC must remain security invoker');
assert.match(groupMessageRpcWrapperMigration, /private\.manage_fni_group_chat_message/, 'privileged message operations must be delegated to the private guarded handler');
assert.match(groupMessageManagementMigration, /v_message\.sender_uid <> v_uid/, 'only message authors may edit their own messages');
assert.match(groupMessageManagementMigration, /coalesce\(v_member_role, 'member'\) not in \('owner', 'moderator'\)/, 'only authors, owners or moderators may delete a group message');
assert.match(groupMessageManagementMigration, /deleted_at = now\(\)[\s\S]*?deleted_by = v_uid/, 'group message deletion must retain an auditable soft-delete tombstone');
assert.match(groupMessageManagementMigration, /attachments = '\[\]'::jsonb[\s\S]*?reactions = '\{\}'::jsonb/, 'deleting a message must detach its media and clear its reactions');
assert.match(groupMessageManagementMigration, /EDIT_GROUP_CHAT_MESSAGE[\s\S]*?DELETE_GROUP_CHAT_MESSAGE/, 'group message changes must be written to the audit log');
assert.match(groupConversationComponent, /saveGroupMessageEdit/, 'authors must have a persisted edit action');
assert.match(groupConversationComponent, /deleteGroupMessage/, 'authors and group moderators must have a persisted delete action');
assert.match(groupConversationComponent, /Delete for everyone/, 'message deletion must require explicit confirmation');
assert.match(groupConversationComponent, /This message was deleted/, 'deleted messages must render a shared tombstone');
assert.match(groupConversationComponent, /edited_at/, 'edited messages must expose their edited status');
console.log('Group message editing, moderator deletion, soft-delete tombstones and audit logging regression checks passed.');


// Group message forwarding regression checks.
const groupMessageForwardingMigration = read('../supabase/migrations/20261128191712_group_chat_message_forwarding.sql');
assert.match(messaging, /forwardGroupChatMessage\(input:/, 'group forwarding must use the shared messaging service');
assert.match(messaging, /rpc\('forward_fni_group_chat_message'/, 'group forwarding must use the secure database RPC');
assert.match(messaging, /targetGroupIds\.length > 10/, 'forwarding must enforce the destination limit in the client service');
assert.match(groupMessageForwardingMigration, /private\.is_group_member\(v_source\.group_id\)/, 'the source message must belong to a group the sender can access');
assert.match(groupMessageForwardingMigration, /private\.is_group_member\(v_target_id\)/, 'every destination must be a group the sender belongs to');
assert.match(groupMessageForwardingMigration, /deleted_at is not null/, 'deleted source messages must not be forwarded');
assert.match(groupMessageForwardingMigration, /forwarded_from/, 'forwarded messages must preserve their original context');
assert.match(groupMessageForwardingMigration, /security invoker/i, 'the exposed forwarding RPC must use security invoker');
assert.match(groupConversationComponent, /openGroupForward/, 'group message actions must expose forwarding');
assert.match(groupConversationComponent, /submitGroupForward/, 'the forwarding dialog must submit selected destination groups');
assert.match(groupConversationComponent, /Forwarded from/, 'forwarded messages must display original sender and group attribution');
assert.match(groupConversationComponent, /Choose up to 10 groups you belong to/, 'the destination picker must explain its membership and selection limits');
console.log('Group message forwarding, membership validation, original attribution and destination picker regression checks passed.');
assert.match(groupConversationComponent, /onForwardToPrivate\(message, group\.name/, 'group messages must offer forwarding into private one-to-one chats');
assert.match(groupConversationComponent, /aria-label="Forward to private chat"/, 'the group message action row must expose a dedicated private-chat forward action');
assert.match(view, /Forwarded from \$\{originalSenderName\} in \$\{sourceGroupName\}/, 'private forwards must retain original group and sender attribution');
assert.match(view, /setForwardTargetMessage\(forwardedMessage\)[\s\S]*?setIsForwardModalOpen\(true\)/, 'group-to-private forwarding must open the existing real destination picker');
console.log('Group-to-private forwarding entry point, attribution and existing direct-message destination picker regression checks passed.');
 
// Persistent Saved Messages integration regression checks.
const savedGroupMessagesMigration = read('../supabase/migrations/20261128203000_group_chat_saved_messages.sql');
assert.match(messaging, /saveGroupChatMessage\(input:/, 'group messages must be savable through the shared messaging service');
assert.match(messaging, /from\('group_chat_saved_messages'\)/, 'saved group messages must persist in Supabase');
assert.match(messaging, /getSavedGroupChatMessages\(\)/, 'Saved Messages must load saved group messages from Supabase');
assert.match(messaging, /removeSavedGroupChatMessage\(savedItemId: string\)/, 'members must be able to remove their own saved group messages');
assert.match(groupConversationComponent, /toggleSavedGroupMessage\s*=\s*async\s*\(message: GroupChatMessage\)/, 'group message actions must expose persistent save and unsave operations');
assert.match(view, /Save to Saved Messages/, 'group message actions must label the Saved Messages action clearly');
assert.match(groupConversationComponent, /savedGroupMessageIds\.includes\(message\.id\)[\s\S]*?\? 'Saved' : 'Save'/, 'original group messages must show saved and unsaved states');
assert.match(view, /Saved from groups/, 'Saved Messages must display saved group messages');
assert.match(view, /Search saved messages/, 'Saved Messages must provide search across saved group items');
assert.match(view, /removeSavedGroupChatMessage\(item.id\)/, 'members must be able to remove saved group items from the Saved Messages view');
assert.match(view, /Open group/, 'saved group messages must link back to groups the member still belongs to');
assert.match(savedGroupMessagesMigration, /enable row level security/i, 'saved group messages must have RLS enabled');
assert.match(savedGroupMessagesMigration, /auth\.uid\(\).*user_uid/s, 'saved group messages must be scoped to the authenticated owner');
assert.match(savedGroupMessagesMigration, /private\.is_group_member\(message\.group_id\)/, 'a member must belong to the source group before saving its message');
assert.match(savedGroupMessagesMigration, /unique \(user_uid, source_message_id\)/i, 'a member must not create duplicate saves for the same source message');
console.log('Persistent, per-member group Saved Messages backend regression checks passed.');

// Group message read receipts regression checks.
const groupMessageReadReceiptsMigration = read('../supabase/migrations/20261128194500_group_chat_message_read_receipts.sql');
assert.match(messaging, /getGroupChatMessageReadReceipts\(groupId: string, messageIds: string\[\]\)/, 'group read receipts must be loaded through the messaging service');
assert.match(messaging, /rpc\('mark_fni_group_chat_messages_read'/, 'group read receipts must be recorded through the guarded database RPC');
assert.match(messaging, /subscribeToGroupChatMessageReads/, 'group read receipts must synchronize through Realtime');
assert.match(groupMessageReadReceiptsMigration, /private\.is_group_member\(group_id\)/, 'only members of a group may view its read receipts');
assert.match(groupMessageReadReceiptsMigration, /security invoker/i, 'the exposed read receipt RPC must remain security invoker');
assert.match(groupMessageReadReceiptsMigration, /security definer[\s\S]*?set search_path = public, private, pg_temp/i, 'the private read receipt handler must use a fixed search path');
assert.match(groupMessageReadReceiptsMigration, /cardinality\(p_message_ids\) > 200/, 'read receipt batches must be bounded');
assert.match(groupMessageReadReceiptsMigration, /m\.sender_uid <> v_uid/, 'members must not create read receipts for their own messages');
assert.match(groupConversationComponent, /markGroupChatMessagesRead\(group\.id, unreadIds\)/, 'opening a group must mark incoming history as read');
assert.match(groupConversationComponent, /Seen by \$\{readers\.length\}/, 'the sender must see how many group members read their message');
assert.match(groupConversationComponent, /readersOpenMessageId === message\.id/, 'senders must be able to open the member-level seen list');
console.log('Group read receipt authorization, batch marking, Realtime updates and seen-by UI regression checks passed.');
 
// Group @mention autocomplete, persisted member IDs, clickable mentions and notification fan-out.
const groupMentionMigration = read('../supabase/migrations/20261128195000_group_chat_message_mentions_notifications.sql');
assert.match(groupMentionMigration, /after insert on public\.group_chat_messages/i, 'group mentions must notify from the persisted database message');
assert.match(groupMentionMigration, /private\.notify_group_chat_message_mentions/i, 'group mention notification handler must be private');
assert.match(groupMentionMigration, /security definer[\s\S]*?set search_path = public, private, pg_temp/i, 'mention notification handler must use a fixed search path');
assert.match(groupMentionMigration, /gm\.group_id = new\.group_id[\s\S]*?gm\.user_id = v_recipient_uid/i, 'only members of the message group may receive a mention notification');
assert.match(groupMentionMigration, /v_recipient_uid = new\.sender_uid/i, 'the sender must not receive their own mention notification');
assert.match(groupMentionMigration, /on conflict \(id\) do nothing/i, 'mention notification fan-out must be idempotent');
assert.match(messaging, /mentions: input\.mentions \|\| \[\]/, 'selected member IDs must persist with the group message');
assert.match(groupConversationComponent, /MentionAutocompleteDropdown[\s\S]*?groupMembers\.map\(member => \({ id: member\.user_id, fullName: member\.full_name/, 'group mention suggestions must be drawn from actual group members');
assert.match(groupConversationComponent, /mentions: mentionsSnapshot/, 'selected group mention IDs must be sent with the message');
assert.match(groupConversationComponent, /renderGroupMessageContent[\s\S]*?setMembersOpen\(true\)/, 'mentions in saved messages must be interactive and open the member directory');
assert.match(types, /\| 'group_chat_mention'/, 'group mention notification type must be recognized');
assert.match(notificationService, /n\.type === 'group_chat_mention'/, 'group mention notifications must respect group-message preferences');
console.log('Group @mention membership suggestions, persisted recipient IDs, clickable mentions and secure notification fan-out regression checks passed.');



// Persistent group voice-note recording and playback regression checks.
assert.match(view, /const startGroupVoiceRecording = async/, 'group chats must expose microphone recording');
assert.match(view, /navigator\.mediaDevices\?\.getUserMedia/, 'group voice notes must request microphone permission through the browser');
assert.match(view, /groupVoiceRecorderRef\.current = recorder/, 'group voice recordings must retain the active MediaRecorder');
assert.match(view, /pauseGroupVoiceRecording/, 'group voice recordings must support pausing');
assert.match(view, /resumeGroupVoiceRecording/, 'group voice recordings must support resuming');
assert.match(view, /cancelGroupVoiceRecording/, 'group voice recordings must be discardable without upload');
assert.match(view, /finishGroupVoiceRecording/, 'group voice recordings must have an explicit send action');
assert.match(view, /MessagingService\.uploadChatAttachment\(currentUserId, file\)/, 'group voice notes must use authenticated private media storage');
assert.match(view, /messageType: 'voice'/, 'recorded audio must be persisted as a voice message');
assert.match(view, /content: `🎤 Voice Note \(\$\{duration\}\)`/, 'group voice notes must retain their duration in the message record');
assert.match(view, /MessagingService\.sendGroupChatMessage\(\{[\s\S]*?messageType: 'voice',[\s\S]*?attachments: \[attachment\]/, 'group voice notes must be saved as persistent group messages');
assert.match(view, /groupAttachmentUrls\[attachment\.path\]/, 'group audio playback must use refreshed signed URLs');
assert.match(view, /<TelegramMediaAttachment[\s\S]*?isVoiceNote=\{message\.message_type === 'voice'\}/, 'group voice notes must render through the custom audio player');
assert.match(view, /aria-label="Record group voice note"/, 'the group composer must expose a clearly labelled record action');
console.log('Persistent group voice-note recording, upload, playback and discard regression checks passed.');


// Mobile group-chat swipe-to-reply regression checks.
assert.match(view, /const handleGroupMessageTouchStart = \(message: GroupChatMessage, event: React\.TouchEvent<HTMLElement>\)/, 'group messages must track the initial touch position');
assert.match(view, /const handleGroupMessageTouchMove = \(event: React\.TouchEvent<HTMLElement>\)/, 'group messages must track horizontal swipe movement');
assert.match(view, /Math\.max\(-72, deltaX\)/, 'group message swipe movement must be capped');
assert.match(view, /groupSwipeOffset <= -56/, 'a deliberate left swipe must trigger group reply');
assert.match(view, /onTouchStart=\{event => handleGroupMessageTouchStart\(message, event\)\}/, 'group message bubbles must support touch-to-reply');
assert.match(view, /onTouchEnd=\{\(\) => handleGroupMessageTouchEnd\(message\)\}/, 'group message touch release must complete reply selection');
assert.match(view, /groupComposerRef\.current\?\.focus\(\)/, 'swiping a group message to reply must focus the composer');
console.log('Mobile group-chat swipe-to-reply regression checks passed.');


// Saved-message status synchronization and exact source navigation.
assert.match(messaging, /getSavedGroupChatMessageIds\(groupId: string\)/, 'group chat must load saved message IDs for the current member');
assert.match(messaging, /subscribeToMySavedGroupChatMessages\(onChange:/, 'the Saved Messages collection must synchronize across devices');
assert.match(messaging, /subscribeToSavedGroupChatMessages\(groupId: string/, 'saved status must synchronize through Realtime');
assert.match(messaging, /removeSavedGroupChatMessageBySource\(sourceMessageId: string\)/, 'members must be able to unsave from the original group message');
assert.match(messaging, /getGroupChatMessageById\(groupId: string, messageId: string\)/, 'saved items must resolve their exact source message');
assert.match(groupConversationComponent, /savedGroupMessageIds\.includes\(message\.id\)/, 'original group messages must display their saved state');
assert.match(view, /pendingSavedSource/, 'opening a saved item must carry its original message ID');
assert.match(view, /initialMessageId=\{pendingSavedSource/, 'group chat must navigate to the exact saved source message');
assert.match(view, /getGroupChatMessageById\(group\.id, initialMessageId\)/, 'source navigation must fetch the original message even when it is outside the latest page');
console.log('Saved-message live status synchronization and exact source navigation regression checks passed.');


// Group chat Stitch layout regression checks.
const groupConversation = view.slice(view.indexOf('const GroupChatConversation: React.FC'), view.indexOf('export const MessagingView: React.FC'));
assert.match(groupConversation, /fni-group-chat-shell/, 'group chat must expose a dedicated Stitch conversation surface');
assert.match(groupConversation, /fni-group-chat-header/, 'group chat header must use the Stitch layout hook');
assert.match(groupConversation, /fni-group-chat-pinned-banner/, 'pinned group messages must use the dedicated Stitch banner');
assert.match(groupConversation, /fni-group-chat-stream/, 'group messages must remain in the styled scrollable conversation stream');
assert.match(groupConversation, /fni-group-chat-message/, 'group message bubbles must expose the Stitch surface hook');
assert.match(groupConversation, /fni-group-chat-composer/, 'group composer must use the Stitch footer layout');
assert.match(groupConversation, /fni-group-chat-input/, 'group composer input must expose the Stitch control hook');
assert.match(groupConversation, /role="status" aria-live="polite"/, 'group voice recording state must be announced accessibly');
assert.ok(css.includes('.fni-group-chat-shell'), 'group chat must have shared Stitch surface tokens');
assert.ok(css.includes('html.dark .fni-group-chat-shell'), 'group chat must have a dedicated dark theme treatment');
assert.ok(css.includes('@media(max-width:640px)'), 'group chat must have a mobile-first layout adjustment');
assert.ok(css.includes('env(safe-area-inset-bottom)'), 'group composer must respect mobile safe-area insets');
console.log('Group chat Stitch layout, mobile spacing, safe-area and dark-mode regression checks passed.');


// Group topic navigation and persistence regression checks.
assert.match(messaging, /topic_key\?: GroupChatTopicKey/, 'group message records must carry their persisted topic key');
assert.match(messaging, /GROUP_CHAT_TOPICS = \[/, 'group topics must be centrally defined');
assert.match(messaging, /\.eq\('topic_key', topicKey\)/, 'group history must load only the selected topic');
assert.match(messaging, /topic_key: input\.topicKey \|\| 'general'/, 'new group messages must persist their selected topic');
assert.match(view, /role="tablist"/, 'group topics must be accessible as a tab list');
assert.match(view, /aria-selected=\{selected\}/, 'the active group topic must expose its selected state');
assert.match(view, /setActiveTopicKey\(topic\.key\)/, 'members must be able to switch group topics');
assert.match(view, /\(message\.topic_key \|\| 'general'\) === activeTopicKey/, 'Realtime and rendered messages must remain isolated to the selected topic');
assert.match(view, /topicKey: activeTopicKey/, 'text, media and voice messages must be sent to the active topic');
console.log('Group topic persistence, filtering, accessible navigation and Realtime isolation regression checks passed.');
assert.match(groupConversation, /Choose meeting participants/, 'admins must be able to choose who receives a group meeting invite');
assert.match(groupConversation, /canManageMeetings/, 'participant selection must be exposed only to meeting managers');
assert.match(groupConversation, /meetingInviteIds\.includes\(member\.user_id\)/, 'group meeting invite selection must track individual members');
assert.match(view, /invitedMemberIds: memberIds/, 'selected group members must be passed to the meeting session');
console.log('Admin group meeting participant selection regression checks passed.');


const groupTopicMigration = read('../supabase/migrations/20261128212853_group_chat_topics.sql');
assert.match(groupTopicMigration, /add column if not exists topic_key/, 'group topics must be stored on persisted group messages');
assert.match(groupTopicMigration, /default 'general'/, 'existing messages must remain in General Discussion');
assert.match(messaging, /topic_key: input\.topicKey \|\| 'general'/, 'new messages must persist their selected topic');
assert.match(view, /GROUP_CHAT_TOPICS\.map\(topic =>/, 'group chat must expose the topic navigation');
assert.match(view, /setActiveTopicKey\(topic\.key\)/, 'topic navigation must switch the active conversation filter');
assert.match(view, /topicKey: activeTopicKey/, 'group message fetch and send operations must be scoped to the selected topic');
assert.match(view, /setActiveTopicKey\(topic\.key\)/, 'topic navigation must update the selected topic');
console.log('Persistent group chat topics and topic-filtered conversation regression checks passed.');


const linkPreview = read('../src/components/communication/TelegramLinkPreview.tsx');
assert.match(view, /linkifyMessageText, TelegramLinkPreview/, 'chat bubbles must load the shared Telegram link renderer');
assert.match(view, /linkifyMessageText\(message\.content/, 'group messages must turn URLs into tappable links');
assert.match(view, /linkifyMessageText\(text\.substring\(lastIndex, match\.index\)/, 'private and community message text must linkify text before mentions');
assert.match(view, /<TelegramLinkPreview text=\{message\.content\} isMine=\{mine\}/, 'group messages must show rich link previews');
assert.match(view, /<TelegramLinkPreview text=\{msg\.content \|\| ''\} isMine=\{isMine\}/, 'private and community messages must show rich link previews');
assert.match(linkPreview, /target="_blank"/, 'shared URLs must open in a separate browsing context');
assert.match(linkPreview, /rel="noopener noreferrer nofollow"/, 'external links must use safe link attributes');
assert.match(linkPreview, /api\.microlink\.io/, 'link previews must request Open Graph metadata');
assert.ok(linkPreview.includes('[a-z0-9-]+') && linkPreview.includes('[a-z]{2,}'), 'bare domains must also be detected as links');
assert.match(linkPreview, /line-clamp-2/, 'link preview titles must use a compact Telegram-style card');
assert.match(linkPreview, /metadata\?\.image/, 'link previews must display a site thumbnail when available');
console.log('Telegram-style clickable links and rich preview regression checks passed.');

const composerStyles = read('../src/index.css');
const composerThemeStyles = read('../src/components/layout/fniGlobalContrastOverrides.css');
const portalDarkTheme = read('../src/components/layout/portalDarkTheme.css');
const allScreensTheme = read('../src/components/layout/fniAllScreensThemeConsistency.css');
const accountSettings = read('../src/components/profile/ProfileSettingsModal.tsx');
const accountRequests = read('../src/services/userSettingsService.ts');
const accountAdmin = read('../src/components/admin/AdminManagementView.tsx');
const accountDeleteFunction = read('../supabase/functions/delete-own-account/index.ts');
assert.match(linkPreview, /if \(!firstUrl\) return null/, 'a detected URL must always render a preview card even when metadata lookup fails');
assert.match(linkPreview, /previewTitle = metadata\?\.title \|\| host/, 'link previews must fall back to the site host when metadata is unavailable');
assert.match(composerStyles, /html:not\(\.dark\).*fni-composer-input textarea/, 'light-mode private chat draft text must have explicit contrast');
assert.match(composerStyles, /html:not\(\.dark\) \.fni-group-chat-input/, 'light-mode group chat draft text must have explicit contrast');
assert.match(composerThemeStyles, /fni-wa-composer-textarea[\s\S]*max-height: min\(128px, 30vh\) !important/, 'composer input growth must be bounded and scroll internally after the limit');
assert.match(composerThemeStyles, /fni-wa-composer-field[\s\S]*background: var\(--card\) !important/, 'composer surfaces must follow the active light or dark semantic theme');
assert.match(composerThemeStyles, /html\.dark #root \.fni-messages-stitch \.fni-wa-composer-field[\s\S]*background: var\(--card\) !important/, 'dark composer surfaces must override legacy chat colors with the semantic card token');
assert.match(composerThemeStyles, /html\.dark #root \.fni-messages-stitch \.fni-wa-composer-field \.fni-wa-composer-textarea[\s\S]*background: transparent !important/, 'dark composer textareas must remain transparent over the semantic card surface');
assert.match(portalDarkTheme, /:not\(\.fni-messages-search-input\):not\(\.fni-wa-composer-textarea\)/, 'portal-wide input styling must not override the dedicated chat composer surface');
assert.match(portalDarkTheme, /:is\(input,textarea\):not\(\.fni-wa-composer-textarea\)::placeholder/, 'portal-wide placeholder styling must not override the composer token');
assert.match(portalDarkTheme, /:is\(button,a,select,input,textarea,\[role="tab"\]\):not\(\.fni-wa-composer-textarea\):focus-visible/, 'portal-wide focus styling must not override the composer focus indicator');
assert.match(allScreensTheme, /:is\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),select,textarea\):not\(\.fni-wa-composer-textarea\)/, 'light-mode portal form styling must not override the chat composer text color');
assert.match(allScreensTheme, /:is\(input,textarea\):not\(\.fni-wa-composer-textarea\)::placeholder/, 'light-mode portal placeholder styling must not override composer contrast');
assert.match(composerThemeStyles, /prefers-reduced-motion: reduce[\s\S]*fni-premium-composer-send/, 'composer transitions must respect reduced-motion preferences');
assert.match(view, /getLocalChatFileKind/, 'chat attachments must fall back to file extensions when MIME metadata is missing');
assert.match(view, /Preview \$\{file\.name\}/, 'staged audio and PDF attachments must expose local previews before sending');
assert.match(accountSettings, /FNI Administration must approve it before my sign-in and personal profile are removed/, 'members must explicitly acknowledge administrator approval for account deletion');
assert.match(accountRequests, /supabase\.functions\.invoke\('delete-own-account'/, 'admin approval must invoke the privileged account deletion function');
assert.match(accountAdmin, /Decision history/, 'completed account deletion decisions must remain available in admin history');
assert.match(accountDeleteFunction, /if \(!callerIsAdmin\)/, 'only administrators may execute account deletion');
assert.match(accountDeleteFunction, /supabase_user_id/, 'account deletion must resolve the Supabase Auth UUID separately from the profile ID');
console.log('Link/media preview visibility, light-mode composer contrast, and approval-gated account deletion regression checks passed.');

const callDeliveryService = read('../src/services/messagingService.ts');
const notificationDeliveryService = read('../src/services/notificationService.ts');
assert.match(supabase, /static async getCommunityMessagesSince\(after: string\)/, 'community chat must provide paginated server-side catch-up after a saved cursor');
assert.match(supabase, /\.gte\('created_at', after\)/, 'catch-up must query messages committed while the client was offline');
assert.match(callDeliveryService, /getCommunityMessagesSince\(catchupAfter\)/, 'cached tutors must fetch all missed community messages after reconnect');
assert.match(view, /status === 'SUBSCRIBED'[\s\S]*?loadActiveMessages\(selectedChatId\)/, 'Realtime resubscription must reconcile missed messages from the database');
assert.match(view, /status === 'SUBSCRIBED'[\s\S]*?loadActiveMessages\('community'\)/, 'Realtime resubscription must catch up community messages even when a private chat is selected');
assert.match(view, /await loadActiveMessages\(selectedChatId\)[\s\S]*?await loadActiveMessages\('community'\)/, 'reconnect catch-up must sequence requests to avoid the shared chat request token dropping the active conversation response');
assert.match(view, /setInterval\(\(\) => \{[\s\S]*?loadActiveMessages\('community'\)[\s\S]*?\}, 30000\)/, 'the visible chat safety poll must reconcile the community inbox after silent socket drops');
assert.match(view, /addEventListener\('online', refreshOnReconnect\)/, 'chat must immediately sync when network connectivity returns');
assert.match(view, /loadActiveMessages\('community'\)/, 'reconnect must refresh the tutor community inbox even when a private chat is selected');
assert.doesNotMatch(view, /if \(selectedChatId !== 'community'\) return/, 'community Realtime updates must refresh the inbox while another chat is open');
assert.match(view, /addEventListener\('visibilitychange', handleVisibility\)/, 'chat must catch up when the mobile app returns to the foreground');
assert.match(notificationDeliveryService, /refreshRemoteNotifications/, 'notification inbox must reconcile durable notifications after reconnect');
assert.match(notificationDeliveryService, /status === 'SUBSCRIBED'[\s\S]*?refreshRemoteNotifications\(\)/, 'notification Realtime reconnect must fetch missed notifications');
assert.match(notificationDeliveryService, /addEventListener\('online', handleReconnect\)/, 'notification inbox must refresh as soon as the device reconnects');
console.log('Offline message catch-up, reconnect recovery, and durable notification regression checks passed.');

// Telegram-style broadcast channels regression checks.
const channelView = read('../src/components/communication/ChannelsHubView.tsx');
const channelMigration = read('../supabase/migrations/20261222150000_fni_broadcast_channels.sql');
const messagingView = read('../src/components/communication/MessagingView.tsx');
assert.match(messagingView, /ChannelsHubView/, 'the existing Communication Hub must expose the channels workspace');
assert.match(messagingView, /setIsChannelsViewOpen\(true\)/, 'the chat list must provide a Channels entry point');
assert.match(channelView, /fni_channels/, 'channel discovery must use the persistent Supabase channel table');
assert.match(channelView, /fni_channel_subscribers/, 'channel following must persist subscriber membership');
assert.match(channelView, /fni_channel_messages/, 'channel posts must persist independently from direct and group messages');
assert.match(channelView, /postgres_changes/, 'channel posts must refresh from Supabase Realtime');
assert.match(channelView, /Follow channel/, 'members must be able to follow public channels');
assert.match(channelView, /Only channel administrators can publish posts/, 'channel publishing must be administrator-only');
assert.match(channelMigration, /enable row level security/i, 'all channel tables must enable RLS');
assert.match(channelMigration, /private\.is_fni_admin\(\)/, 'channel creation and administration must be restricted to FNI admins');
assert.match(channelMigration, /fni_channel_messages_admin_publish/, 'only channel admins may publish channel posts');
assert.match(channelMigration, /alter publication supabase_realtime add table public\.fni_channel_messages/i, 'channel posts must be available to Realtime');
console.log('FNI Telegram-style broadcast channel regression checks passed.');
