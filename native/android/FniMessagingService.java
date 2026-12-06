package com.forerunnersnetwork.fnicellsconnect;

import android.app.ActivityManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class FniMessagingService extends MessagingService {
    private static final String CALL_CHANNEL_ID = "fni_incoming_calls";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        Map<String, String> data = remoteMessage.getData();
        if (!"incoming_call".equals(data.get("type"))) return;
        // The in-app realtime listener already renders the call UI while FNI
        // is visible; reserve the system call notification for background use.
        if (isAppForeground()) return;
        showIncomingCall(data);
    }

    private boolean isAppForeground() {
        ActivityManager manager = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (manager == null) return false;
        java.util.List<ActivityManager.RunningAppProcessInfo> processes = manager.getRunningAppProcesses();
        if (processes == null) return false;
        for (ActivityManager.RunningAppProcessInfo process : processes) {
            if (getPackageName().equals(process.processName)) {
                return process.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
            }
        }
        return false;
    }

    private void showIncomingCall(Map<String, String> data) {
        String callId = data.get("callId");
        if (callId == null || callId.trim().isEmpty()) return;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            != android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) return;

        ensureCallChannel();
        String caller = value(data.get("callerName"), "FNI Member");
        String title = value(data.get("title"), "Incoming FNI Call");
        String body = value(data.get("body"), caller + " is calling you");
        String callType = value(data.get("callType"), "voice");
        int notificationId = ("fni-call-" + callId).hashCode();

        PendingIntent openIntent = callPendingIntent(callId, caller, callType, "open", notificationId);
        PendingIntent answerIntent = callPendingIntent(callId, caller, callType, "answer", notificationId + 1);
        PendingIntent declineIntent = callPendingIntent(callId, caller, callType, "decline", notificationId + 2);

        Notification notification = new NotificationCompat.Builder(this, CALL_CHANNEL_ID)
            .setSmallIcon(R.drawable.fni_notification_icon)
            .setContentTitle(title)
            .setContentText(body)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(false)
            .setOngoing(true)
            .setOnlyAlertOnce(false)
            .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE))
            .setVibrate(new long[] { 0, 700, 450, 700, 450, 900 })
            .setContentIntent(openIntent)
            .setFullScreenIntent(openIntent, true)
            .addAction(0, "Decline", declineIntent)
            .addAction(0, "Answer", answerIntent)
            .setTimeoutAfter(60000)
            .build();

        NotificationManagerCompat.from(this).notify(notificationId, notification);
    }

    private PendingIntent callPendingIntent(String callId, String caller, String callType, String action, int requestCode) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(getPackageName() + ".INCOMING_CALL." + callId + "." + action);
        intent.putExtra("fni_call_id", callId);
        intent.putExtra("fni_caller_name", caller);
        intent.putExtra("fni_call_type", callType);
        intent.putExtra("fni_call_action", action);
        intent.putExtra("fni_notification_id", ("fni-call-" + callId).hashCode());
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void ensureCallChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || manager.getNotificationChannel(CALL_CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CALL_CHANNEL_ID, "FNI Calls & Meetings", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Ringing alerts for incoming FNI voice and video calls");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 700, 450, 700, 450, 900 });
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
        manager.createNotificationChannel(channel);
    }

    private String value(String value, String fallback) {
        return value == null || value.trim().isEmpty() ? fallback : value;
    }
}
