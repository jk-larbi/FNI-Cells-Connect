package com.forerunnersnetwork.fnicellsconnect;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Environment;
import android.database.Cursor;
import java.io.InputStream;
import java.security.MessageDigest;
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
        ),
        @Permission(
            strings = { Manifest.permission.RECORD_AUDIO },
            alias = "callAudio"
        ),
        @Permission(
            strings = { Manifest.permission.CAMERA },
            alias = "callVideo"
        )
    }
)
public class FniAndroidPlugin extends Plugin {
    @PluginMethod
    public void setSystemBars(PluginCall call) {
        String statusColor = call.getString("statusBarColor");
        String navigationColor = call.getString("navigationBarColor");
        boolean darkStatusIcons = call.getBoolean("darkStatusBarIcons", false);
        boolean darkNavigationIcons = call.getBoolean("darkNavigationBarIcons", false);
        if (statusColor == null || navigationColor == null) {
            call.reject("Both system-bar colors are required.");
            return;
        }
        try {
            final int status = android.graphics.Color.parseColor(statusColor);
            final int navigation = android.graphics.Color.parseColor(navigationColor);
            getActivity().runOnUiThread(() -> {
                android.view.Window window = getActivity().getWindow();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    window.setStatusBarColor(status);
                    window.setNavigationBarColor(navigation);
                }
                androidx.core.view.WindowInsetsControllerCompat controller =
                    androidx.core.view.WindowCompat.getInsetsController(window, window.getDecorView());
                controller.setAppearanceLightStatusBars(darkStatusIcons);
                controller.setAppearanceLightNavigationBars(darkNavigationIcons);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.setStatusBarContrastEnforced(false);
                    window.setNavigationBarContrastEnforced(false);
                }
                call.resolve();
            });
        } catch (IllegalArgumentException error) {
            call.reject("Invalid system-bar theme color.", error);
        }
    }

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
    public void requestCallAudioPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || granted(getContext(), Manifest.permission.RECORD_AUDIO)) {
            call.resolve(permissionSnapshot());
            return;
        }
        requestPermissionForAlias("callAudio", call, "callAudioPermissionsCallback");
    }

    @PermissionCallback
    public void callAudioPermissionsCallback(PluginCall call) {
        call.resolve(permissionSnapshot());
    }

    @PluginMethod
    public void requestCallVideoPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || granted(getContext(), Manifest.permission.CAMERA)) {
            call.resolve(permissionSnapshot());
            return;
        }
        requestPermissionForAlias("callVideo", call, "callVideoPermissionsCallback");
    }

    @PermissionCallback
    public void callVideoPermissionsCallback(PluginCall call) {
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

    @PluginMethod
    public void downloadApk(PluginCall call) {
        String url = call.getString("url");
        String filename = call.getString("filename", "FNI-Cells-Connect-update.apk");
        if (url == null || !url.startsWith("https://")) {
            call.reject("A secure HTTPS APK download URL is required.");
            return;
        }
        try {
            DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager == null) {
                call.reject("Android Download Manager is unavailable on this device.");
                return;
            }
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("FNI Cells Connect update");
            request.setDescription("Downloading the latest FNI Cells Connect APK");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(false);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename);
            long downloadId = manager.enqueue(request);
            JSObject result = new JSObject();
            result.put("downloadId", downloadId);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Android could not start the APK download.", error);
        }
    }

    private long readDownloadId(PluginCall call) {
        try {
            Object raw = call.getData().opt("downloadId");
            if (raw instanceof Number) {
                return ((Number) raw).longValue();
            }
            if (raw != null) {
                return Long.parseLong(String.valueOf(raw).trim());
            }
        } catch (Exception ignored) {}
        return -1L;
    }

    @PluginMethod
    public void getApkDownloadStatus(PluginCall call) {
        long downloadId = readDownloadId(call);
        if (downloadId <= 0) {
            call.reject("A valid Android download ID is required.");
            return;
        }
        DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            call.reject("Android Download Manager is unavailable.");
            return;
        }
        Cursor cursor = null;
        try {
            cursor = manager.query(new DownloadManager.Query().setFilterById(downloadId));
            if (cursor == null || !cursor.moveToFirst()) {
                call.reject("The Android APK download could not be found.");
                return;
            }
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long downloaded = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            JSObject result = new JSObject();
            result.put("downloadedBytes", downloaded);
            result.put("totalBytes", total);
            if (status == DownloadManager.STATUS_SUCCESSFUL) {
                Uri uri = manager.getUriForDownloadedFile(downloadId);
                if (uri == null) {
                    call.reject("Android completed the download but could not open the APK file.");
                    return;
                }
                String expectedSha256 = call.getString("sha256");
                if (expectedSha256 != null && expectedSha256.trim().length() == 64) {
                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    try (InputStream input = getContext().getContentResolver().openInputStream(uri)) {
                        if (input == null) throw new IllegalStateException("Could not read downloaded APK.");
                        byte[] buffer = new byte[16384];
                        int count;
                        while ((count = input.read(buffer)) != -1) digest.update(buffer, 0, count);
                    }
                    StringBuilder actual = new StringBuilder();
                    for (byte value : digest.digest()) actual.append(String.format(java.util.Locale.US, "%02x", value & 0xff));
                    if (!actual.toString().equalsIgnoreCase(expectedSha256.trim())) {
                        manager.remove(downloadId);
                        call.reject("The downloaded APK failed its SHA-256 integrity check. Please retry.");
                        return;
                    }
                    result.put("sha256Verified", true);
                }
                result.put("status", "successful");
                result.put("uri", uri.toString());
            } else if (status == DownloadManager.STATUS_FAILED) {
                int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                result.put("status", "failed");
                result.put("reason", reason);
            } else if (status == DownloadManager.STATUS_PAUSED) {
                result.put("status", "paused");
                result.put("reason", cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON)));
            } else {
                result.put("status", status == DownloadManager.STATUS_PENDING ? "pending" : "running");
            }
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not read Android APK download status.", error);
        } finally {
            if (cursor != null) cursor.close();
        }
    }

    @PluginMethod
    public void openDownloadedApk(PluginCall call) {
        long downloadId = readDownloadId(call);
        DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        if (downloadId <= 0 || manager == null) {
            call.reject("The downloaded APK is not available.");
            return;
        }
        try {
            Uri apkUri = manager.getUriForDownloadedFile(downloadId);
            if (apkUri == null) {
                call.reject("The APK has not finished downloading.");
                return;
            }
            if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName()));
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(settings);
                JSObject result = new JSObject();
                result.put("permissionRequired", true);
                call.resolve(result);
                return;
            }
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(apkUri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(install);
            JSObject result = new JSObject();
            result.put("permissionRequired", false);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Android could not open the downloaded APK installer.", error);
        }
    }

}
