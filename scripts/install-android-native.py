from pathlib import Path
import shutil
import xml.etree.ElementTree as ET

java_root = Path("android/app/src/main/java")
activities = list(java_root.rglob("MainActivity.java"))
if len(activities) != 1:
    raise SystemExit(f"Expected one MainActivity.java, found {len(activities)}")
activity = activities[0]
source = activity.read_text()
first_line = source.splitlines()[0].strip()
if not first_line.startswith("package ") or not first_line.endswith(";"):
    raise SystemExit("Could not resolve the generated Android package name.")
package_name = first_line[len("package "):-1].strip()
if package_name != "com.forerunnersnetwork.fnicellsconnect":
    raise SystemExit(f"Unexpected Android package: {package_name}")
package_dir = java_root / package_name.replace(".", "/")
package_dir.mkdir(parents=True, exist_ok=True)

native_sources = Path("native/android")
for filename in ["FniAndroidPlugin.java", "FniMessagingService.java"]:
    source_file = native_sources / filename
    if not source_file.is_file():
        raise SystemExit(f"Missing native Android source: {source_file}")
    shutil.copy2(source_file, package_dir / filename)

drawable = Path("android/app/src/main/res/drawable")
drawable.mkdir(parents=True, exist_ok=True)
shutil.copy2(native_sources / "fni_notification_icon.xml", drawable / "fni_notification_icon.xml")

# The Capacitor push plugin keeps Firebase Messaging as an implementation
# dependency of its library. The app's custom FirebaseMessagingService extends
# that API directly, so expose the same Firebase Messaging version to app code.
app_gradle = Path("android/app/build.gradle")
if not app_gradle.is_file():
    raise SystemExit("android/app/build.gradle was not generated.")
gradle_source = app_gradle.read_text()
if "com.google.firebase:firebase-messaging" not in gradle_source:
    dependency_block = "dependencies {"
    if dependency_block not in gradle_source:
        raise SystemExit("Could not find app dependencies block in android/app/build.gradle.")
    gradle_source = gradle_source.replace(
        dependency_block,
        dependency_block + chr(10) + "    implementation 'com.google.firebase:firebase-messaging:25.0.1'",
        1,
    )
    app_gradle.write_text(gradle_source)

# Ensure the Android imports required by the custom call entry point exist.
imports = []
if "import android.os.Build;" not in source:
    imports.append("import android.os.Build;")
if "import android.os.Bundle;" not in source:
    imports.append("import android.os.Bundle;")
if imports:
    package_end = source.find(chr(10))
    if package_end < 0:
        raise SystemExit("Generated MainActivity has no package declaration.")
    source = source[:package_end + 1] + chr(10).join(imports) + chr(10) + source[package_end + 1:]

# Capacitor templates vary: some already define onCreate, others use an empty
# MainActivity class. Register the plugin before BridgeActivity initializes.
class_marker = "public class MainActivity extends BridgeActivity {"
if "super.onCreate(savedInstanceState);" not in source:
    if class_marker not in source:
        raise SystemExit("Generated MainActivity does not match the expected Capacitor Java template.")
    on_create = """
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FniAndroidPlugin.class);
        super.onCreate(savedInstanceState);
    }
"""
    source = source.replace(class_marker, class_marker + on_create, 1)
elif "registerPlugin(FniAndroidPlugin.class);" not in source:
    source = source.replace(
        "super.onCreate(savedInstanceState);",
        "registerPlugin(FniAndroidPlugin.class);" + chr(10) + "        super.onCreate(savedInstanceState);",
        1,
    )

lock_screen = """
        if (getIntent() != null && getIntent().hasExtra("fni_call_id")) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            }
            getWindow().addFlags(
                android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            );
        }
"""
if "FNI_CALL_LOCKSCREEN_READY" not in source:
    marker = "super.onCreate(savedInstanceState);"
    source = source.replace(marker, marker + chr(10) + "        // FNI_CALL_LOCKSCREEN_READY" + chr(10) + lock_screen, 1)
activity.write_text(source)

# Android may reuse an existing MainActivity when a full-screen call intent
# arrives. Re-apply lock-screen flags in onNewIntent as well as onCreate so
# incoming calls can wake and present the call screen over the keyguard.
new_intent_marker = "FNI_CALL_LOCKSCREEN_NEW_INTENT_READY"
if new_intent_marker not in source:
    new_intent_handler = """
    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.hasExtra("fni_call_id")) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            }
            getWindow().addFlags(
                android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            );
        }
    }
    // FNI_CALL_LOCKSCREEN_NEW_INTENT_READY
"""
    class_end = source.rfind("}")
    if class_end < 0:
        raise SystemExit("Could not find the end of MainActivity for the incoming-call intent handler.")
    source = source[:class_end] + new_intent_handler + source[class_end:]
    activity.write_text(source)

manifest_path = Path("android/app/src/main/AndroidManifest.xml")
tree = ET.parse(manifest_path)
root = tree.getroot()
android_ns = "http://schemas.android.com/apk/res/android"
tools_ns = "http://schemas.android.com/tools"
ET.register_namespace("android", android_ns)
ET.register_namespace("tools", tools_ns)

required_permissions = [
    "android.permission.CAMERA",
    "android.permission.RECORD_AUDIO",
    "android.permission.MODIFY_AUDIO_SETTINGS",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.USE_FULL_SCREEN_INTENT",
    "android.permission.WAKE_LOCK",
    "android.permission.VIBRATE",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.RECEIVE_BOOT_COMPLETED",
]
existing = {node.get(f"{{{android_ns}}}name") for node in root.findall("uses-permission")}
for permission in required_permissions:
    if permission not in existing:
        ET.SubElement(root, "uses-permission", {f"{{{android_ns}}}name": permission})

application = root.find("application")
if application is None:
    raise SystemExit("AndroidManifest.xml has no application element.")

default_service_name = "com.capacitorjs.plugins.pushnotifications.MessagingService"
default_service_found = False
for service in application.findall("service"):
    name = service.get(f"{{{android_ns}}}name", "")
    if "pushnotifications.MessagingService" in name:
        service.set(f"{{{tools_ns}}}node", "remove")
        default_service_found = True
if not default_service_found:
    ET.SubElement(application, "service", {
        f"{{{android_ns}}}name": default_service_name,
        f"{{{tools_ns}}}node": "remove",
    })

custom_service_name = package_name + ".FniMessagingService"
custom_service = next((
    node for node in application.findall("service")
    if node.get(f"{{{android_ns}}}name") == custom_service_name
), None)
if custom_service is None:
    custom_service = ET.SubElement(application, "service", {
        f"{{{android_ns}}}name": custom_service_name,
        f"{{{android_ns}}}exported": "false",
    })
intent_filter = custom_service.find("intent-filter")
if intent_filter is None:
    intent_filter = ET.SubElement(custom_service, "intent-filter")
if not any(action.get(f"{{{android_ns}}}name") == "com.google.firebase.MESSAGING_EVENT"
           for action in intent_filter.findall("action")):
    ET.SubElement(intent_filter, "action", {
        f"{{{android_ns}}}name": "com.google.firebase.MESSAGING_EVENT"
    })

tree.write(manifest_path, encoding="utf-8", xml_declaration=True)

installed = (package_dir / "FniAndroidPlugin.java").read_text()
receiver = (package_dir / "FniMessagingService.java").read_text()
manifest = ET.parse(manifest_path).getroot()
permission_names = {
    node.get(f"{{{android_ns}}}name")
    for node in manifest.findall("uses-permission")
}
if "registerPlugin(FniAndroidPlugin.class);" not in activity.read_text():
    raise SystemExit("FniAndroidPlugin was not registered in MainActivity.")
if "openFullScreenIntentSettings" not in installed or "requestRuntimePermissions" not in installed:
    raise SystemExit("Native Android permission/settings methods are missing.")
if "setFullScreenIntent" not in receiver or '"incoming_call"' not in receiver:
    raise SystemExit("Native background incoming-call notification handler is missing.")
if "android.permission.USE_FULL_SCREEN_INTENT" not in permission_names:
    raise SystemExit("USE_FULL_SCREEN_INTENT permission is missing from AndroidManifest.xml.")
print("Installed FNI Android runtime permission bridge and native background incoming-call receiver.")
