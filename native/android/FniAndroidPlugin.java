package com.forerunnersnetwork.fnicellsconnect;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "FniAndroid",
    permissions = {
        @Permission(
            strings = {
                Manifest.permission.CAMERA,
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.ACCESS_FINE_LOCATION
            },
            alias = "runtime"
        ),
        @Permission(
            strings = { Manifest.permission.POST_NOTIFICATIONS },
            alias = "notifications"
        )
    }
)
public class FniAndroidPlugin extends Plugin {
    @PluginMethod
    public void requestRuntimePermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            call.resolve(permissionSnapshot());
            return;
        }
        requestPermissionForAlias("runtime", call, "runtimePermissionsCallback");
    }

    @PermissionCallback
    public void runtimePermissionsCallback(PluginCall call) {
        // Android 13+ treats notification permission separately from media and
        // location permissions. Android 12 and below do not expose this prompt.
        if (Build.VERSION.SDK_INT >= 33 && !granted(getContext(), Manifest.permission.POST_NOTIFICATIONS)) {
            requestPermissionForAlias("notifications", call, "notificationsPermissionsCallback");
            return;
        }
        call.resolve(permissionSnapshot());
    }

    @PermissionCallback
    public void notificationsPermissionsCallback(PluginCall call) {
        call.resolve(permissionSnapshot());
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        call.resolve(permissionSnapshot());
    }

    private JSObject permissionSnapshot() {
        Context context = getContext();
        JSObject result = new JSObject();
        result.put("camera", granted(context, Manifest.permission.CAMERA));
        result.put("microphone", granted(context, Manifest.permission.RECORD_AUDIO));
        result.put("coarseLocation", granted(context, Manifest.permission.ACCESS_COARSE_LOCATION));
        result.put("fineLocation", granted(context, Manifest.permission.ACCESS_FINE_LOCATION));
        result.put("notifications", Build.VERSION.SDK_INT < 33 || granted(context, Manifest.permission.POST_NOTIFICATIONS));
        boolean fullScreen = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            fullScreen = manager != null && manager.canUseFullScreenIntent();
        }
        result.put("fullScreenCalls", fullScreen);
        result.put("notificationsEnabled", androidx.core.app.NotificationManagerCompat.from(context).areNotificationsEnabled());
        return result;
    }

    private boolean granted(Context context, String permission) {
        return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void createIncomingCallChannel(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null && manager.getNotificationChannel("fni_incoming_calls") == null) {
                NotificationChannel channel = new NotificationChannel(
                    "fni_incoming_calls",
                    "FNI Incoming Calls",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Ringing alerts for incoming FNI voice and video calls");
                channel.enableVibration(true);
                channel.setVibrationPattern(new long[] { 0, 700, 450, 700, 450, 900 });
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                channel.setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build()
                );
                manager.createNotificationChannel(channel);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        openSettings(call, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:" + getContext().getPackageName())));
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra("android.provider.extra.APP_PACKAGE", getContext().getPackageName());
            intent.putExtra("app_package", getContext().getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName()));
        }
        openSettings(call, intent);
    }

    @PluginMethod
    public void openFullScreenIntentSettings(PluginCall call) {
        Intent intent;
        if (Build.VERSION.SDK_INT >= 34) {
            intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                Uri.parse("package:" + getContext().getPackageName()));
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName()));
        }
        openSettings(call, intent);
    }

    private void openSettings(PluginCall call, Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Android could not open the requested settings page.", error);
        }
    }

    @PluginMethod
    public void getPendingIncomingCall(PluginCall call) {
        Intent intent = getActivity().getIntent();
        JSObject payload = consumeIncomingCallIntent(intent);
        call.resolve(payload);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        JSObject payload = consumeIncomingCallIntent(intent);
        if (payload.has("callId")) {
            notifyListeners("incomingCallAction", payload, true);
        }
    }

    private JSObject consumeIncomingCallIntent(Intent intent) {
        JSObject result = new JSObject();
        if (intent == null) return result;
        Bundle extras = intent.getExtras();
        if (extras == null) return result;
        String callId = extras.getString("fni_call_id");
        if (callId == null || callId.trim().isEmpty()) return result;
        result.put("callId", callId);
        result.put("callerName", extras.getString("fni_caller_name", "FNI Member"));
        result.put("callType", extras.getString("fni_call_type", "voice"));
        result.put("action", extras.getString("fni_call_action", "open"));
        int notificationId = extras.getInt("fni_notification_id", -1);
        if (notificationId >= 0) {
            NotificationManager manager = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancel(notificationId);
        }
        intent.removeExtra("fni_notification_id");
        intent.removeExtra("fni_call_id");
        intent.removeExtra("fni_caller_name");
        intent.removeExtra("fni_call_type");
        intent.removeExtra("fni_call_action");
        return result;
    }
}
