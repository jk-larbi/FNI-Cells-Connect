import assert from 'node:assert/strict';
import fs from 'node:fs';

const plugin = fs.readFileSync('native/android/FniAndroidPlugin.java', 'utf8');
const receiver = fs.readFileSync('native/android/FniMessagingService.java', 'utf8');
const workflow = fs.readFileSync('.github/workflows/android-build.yml', 'utf8');
const installer = fs.readFileSync('scripts/install-android-native.py', 'utf8');
const pushService = fs.readFileSync('src/services/pushNotificationService.ts', 'utf8');
const bridge = fs.readFileSync('src/services/androidNativeBridge.ts', 'utf8');
const callingService = fs.readFileSync('src/services/livekitCallingService.ts', 'utf8');

const calls = fs.readFileSync('src/context/CallContext.tsx', 'utf8');
const edge = fs.readFileSync('supabase/functions/fni-web-push/index.ts', 'utf8');

assert.match(plugin, /private long readDownloadId\(PluginCall call\)/);
assert.match(plugin, /call\.getData\(\)\.opt\("downloadId"\)/);
assert.match(callingService, /Capacitor's BridgeWebChromeClient handles WebView media permission/);
assert.doesNotMatch(callingService, /FniAndroid\.requestCall(Audio|Video)Permissions/);
assert.match(plugin, /requestRuntimePermissions/);
assert.match(plugin, /requestCallAudioPermissions/);
assert.match(plugin, /requestCallVideoPermissions/);
assert.match(bridge, /requestCallAudioPermissions/);
assert.match(bridge, /requestCallVideoPermissions/);
assert.match(installer, /android\.permission\.CAMERA/);
assert.match(installer, /android\.permission\.RECORD_AUDIO/);
assert.match(installer, /android\.permission\.MODIFY_AUDIO_SETTINGS/);
assert.match(plugin, /notificationsPermissionsCallback/);
assert.match(plugin, /createIncomingCallChannel/);
assert.match(plugin, /downloadApk/);
assert.match(plugin, /getApkDownloadStatus/);
assert.match(plugin, /openDownloadedApk/);
assert.match(bridge, /createIncomingCallChannel/);
assert.match(plugin, /openAppSettings/);
assert.match(plugin, /openNotificationSettings/);
assert.match(plugin, /openFullScreenIntentSettings/);
assert.match(plugin, /ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT/);
assert.match(plugin, /getPendingIncomingCall/);
assert.match(receiver, /extends MessagingService/);
assert.match(receiver, /setFullScreenIntent/);
assert.match(receiver, /fni_incoming_calls/);
assert.match(receiver, /"Answer"/);
assert.match(receiver, /"Decline"/);
assert.match(receiver, /"incoming_call"/);
assert.match(workflow, /scripts\/install-android-native\.py/);
assert.match(installer, /FniAndroidPlugin\.class/);
assert.match(installer, /FniMessagingService/);
assert.match(installer, /firebase-messaging:25\.0\.1/);
assert.match(installer, /android\.permission\.USE_FULL_SCREEN_INTENT/);
assert.match(pushService, /FniAndroid\.openNotificationSettings\(\)/);
assert.match(pushService, /requestAndroidRuntimePermissions/);
assert.match(bridge, /registerPlugin<FniAndroidPlugin>\('FniAndroid'\)/);
assert.match(calls, /getPendingIncomingCall/);
assert.match(calls, /payload\.action === 'answer'/);
assert.match(calls, /payload\.action === 'decline'/);

const sendFcmStart = edge.indexOf('async function sendFcm(');
const sendFcmEnd = edge.indexOf('async function getPushServer()', sendFcmStart);
assert.ok(sendFcmStart >= 0 && sendFcmEnd > sendFcmStart, 'sendFcm function must exist');
const sendFcm = edge.slice(sendFcmStart, sendFcmEnd);
assert.match(sendFcm, /const isIncomingCall = notificationType === "incoming_call"/);
assert.match(sendFcm, /if \(!isIncomingCall\)\s*\{\s*message\.notification/s);
assert.match(sendFcm, /ttl: isIncomingCall \? "60s" : "86400s"/);
assert.match(sendFcm, /priority: "HIGH"/);
assert.match(edge, /type: String\(notification\.type \|\| notification\.metadata\?\.type/);

console.log('Android permission settings and background incoming-call regression checks passed.');

assert.match(plugin, /DownloadManager\.Request/);
assert.match(plugin, /VISIBILITY_VISIBLE_NOTIFY_COMPLETED/);
assert.match(plugin, /ACTION_MANAGE_UNKNOWN_APP_SOURCES/);
assert.match(plugin, /openDownloadedApk/);
assert.match(bridge, /downloadApk/);
assert.match(bridge, /getApkDownloadStatus/);
assert.match(bridge, /openDownloadedApk/);

assert.match(receiver, /RingtoneManager\.getDefaultUri\(RingtoneManager\.TYPE_RINGTONE\)/,
  'Incoming calls must use the handset default ringtone');
assert.match(receiver, /AudioAttributes\.USAGE_NOTIFICATION_RINGTONE/,
  'Incoming call channel must use ringtone audio attributes');
assert.match(installer, /onNewIntent\(android\.content\.Intent intent\)/,
  'Reused Android activity must reapply full-screen call handling');
assert.match(installer, /FLAG_SHOW_WHEN_LOCKED/);
assert.match(installer, /FLAG_TURN_SCREEN_ON/);
assert.match(installer, /FNI_CALL_LOCKSCREEN_NEW_INTENT_READY/);
console.log('Android ringtone and lock-screen incoming-call checks passed.');
