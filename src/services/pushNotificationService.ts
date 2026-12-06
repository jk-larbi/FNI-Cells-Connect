import { Capacitor } from '@capacitor/core';
import { FniAndroid, AndroidPermissionSnapshot } from './androidNativeBridge';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '../lib/supabase';

export interface PushPreferences {
  pushEnabled: boolean;
  soundEnabled: boolean;
  notifyOnReports: boolean;
  notifyOnMessages: boolean;
  notifyOnNotes: boolean;
}

export interface PushDiagnosticStatus {
  isAndroidNative: boolean;
  isAppleDevice: boolean;
  isAppleHomeScreen: boolean;
  isStandalone: boolean;
  isHttps: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: NotificationPermission | 'unsupported';
  isSupported: boolean;
  isSubscribed: boolean;
  supportMessage: string | null;
  actionRequired: 'install_pwa' | 'open_settings' | 'enable' | 'active' | 'unsupported';
}

const STORAGE_KEYS = { PREFERENCES_PREFIX: 'fni_push_pref_', TOKEN_PREFIX: 'fni_fcm_token_' };
const FUNCTION_NAME = 'fni-web-push';
let pendingClickData: any = null;

export const isNativeAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export const isAppleMobileWeb = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
};

export const isAppleHomeScreenApp = (): boolean =>
  isAppleMobileWeb() &&
  ((navigator as any).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true);

export const supportsAppleWebPushVersion = (): boolean => {
  if (!isAppleMobileWeb()) return true;
  const ua = navigator.userAgent || '';
  const match = ua.match(/OS (\d+)[_.](\d+)/) || ua.match(/Version\/(\d+)[_.](\d+)/);
  if (!match) return ('PushManager' in window && 'Notification' in window);
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > 16 || (major === 16 && minor >= 4);
};

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function saveNativeToken(userId: string, token: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: {
      action: 'register',
      token,
      kind: 'fcm',
      device: 'FNI Cells Connect Android App',
      platform: 'Android',
    },
  });
  if (error || !data?.success) {
    throw new Error(data?.error || error?.message || 'The Android push token could not be registered with FNI.');
  }
  // Keep the FCM token so it can be re-registered after the server credential
  // is configured, but never report push as enabled when FCM v1 cannot send.
  localStorage.setItem(`${STORAGE_KEYS.TOKEN_PREFIX}${userId}`, token);
  if (data.fcmServerConfigured === false) {
    PushNotificationService.setPreferences(userId, { pushEnabled: false });
    throw new Error('This phone has an FCM token, but Android push delivery is not configured on the FNI server. Add FCM_SERVICE_ACCOUNT_JSON to Supabase Edge Function secrets.');
  }
  PushNotificationService.setPreferences(userId, { pushEnabled: true });
}

export class PushNotificationService {
  static isPushSupported(): boolean {
    if (typeof window === 'undefined') return false;
    if (isNativeAndroid()) return true;
    if (isAppleMobileWeb() && (!isAppleHomeScreenApp() || !supportsAppleWebPushVersion())) return false;
    return 'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      window.isSecureContext;
  }

  static getPermissionState(): NotificationPermission | 'unsupported' {
    if (isNativeAndroid()) return 'default';
    if (!this.isPushSupported()) return 'unsupported';
    return Notification.permission;
  }

  static async getPermissionStateAsync(): Promise<NotificationPermission | 'unsupported'> {
    if (isNativeAndroid()) {
      try {
        const permission = await PushNotifications.checkPermissions();
        if (permission.receive === 'granted') return 'granted';
        if (permission.receive === 'denied') return 'denied';
        return 'default';
      } catch {
        return 'default';
      }
    }
    return this.getPermissionState();
  }

  static getSupportMessage(): string | null {
    if (typeof window === 'undefined') return 'Push alerts are unavailable in this environment. In-app notifications remain available.';
    if (isNativeAndroid()) return null;
    if (isAppleMobileWeb() && !supportsAppleWebPushVersion()) {
      return 'Apple web push requires iOS/iPadOS 16.4 or later. Update this device to use background notifications; in-app alerts remain available.';
    }
    if (isAppleMobileWeb() && !isAppleHomeScreenApp()) {
      return 'On iPhone or iPad, add FNI Cells Connect to your Home Screen and open it from that icon. Apple web push works in the installed Home Screen app, not an ordinary Safari tab. In-app alerts still work.';
    }
    if (!window.isSecureContext) return 'Background push requires the secure HTTPS FNI website.';
    if (!('Notification' in window)) return 'This browser cannot show system notifications. In-app notifications remain available.';
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'This browser does not support web push on this device. In-app alerts remain available.';
    return null;
  }

  static getPreferences(userId: string): PushPreferences {
    try {
      const stored = localStorage.getItem(`${STORAGE_KEYS.PREFERENCES_PREFIX}${userId}`);
      if (stored) return JSON.parse(stored);
    } catch (error) {
      console.warn('Failed to load push preferences', error);
    }
    return { pushEnabled: true, soundEnabled: true, notifyOnReports: true, notifyOnMessages: true, notifyOnNotes: true };
  }

  static setPreferences(userId: string, prefs: Partial<PushPreferences>): PushPreferences {
    const updated = { ...this.getPreferences(userId), ...prefs };
    try {
      localStorage.setItem(`${STORAGE_KEYS.PREFERENCES_PREFIX}${userId}`, JSON.stringify(updated));
    } catch (error) {
      console.warn('Failed to save push preferences', error);
    }
    return updated;
  }

  static async registerServiceWorker(): Promise<ServiceWorkerRegistration> {
    if (!('serviceWorker' in navigator)) throw new Error('This browser does not support service workers.');
    const base = import.meta.env.BASE_URL || '/';
    return navigator.serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' });
  }

  static async syncExistingSubscription(userId?: string): Promise<boolean> {
    if (isNativeAndroid()) {
      if (!userId) return false;
      try {
        const permission = await PushNotifications.checkPermissions();
        if (permission.receive !== 'granted') return false;
        // Always ask Firebase for the current registration token. FCM tokens
        // can rotate after reinstall, restore, or Firebase invalidation.
        await this.registerNativeToken(userId);
        return Boolean(localStorage.getItem(`${STORAGE_KEYS.TOKEN_PREFIX}${userId}`)) && this.getPreferences(userId).pushEnabled;
      } catch (error) {
        console.warn('Could not restore Android FCM registration:', error);
        return false;
      }
    }
    if (!this.isPushSupported() || Notification.permission !== 'granted') return false;
    try {
      const registration = await this.registerServiceWorker();
      try { await registration.update(); } catch (updateError) {
        console.warn('FNI service worker update check did not complete:', updateError);
      }
      await navigator.serviceWorker.ready;

      // iOS can expire or discard a web-push subscription while preserving
      // notification permission. Recreate it on the next authenticated app
      // launch instead of leaving the device permanently marked inactive.
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const { data: keyData, error: keyError } = await supabase.functions.invoke(FUNCTION_NAME, {
          body: { action: 'get_public_key' },
        });
        if (keyError || !keyData?.publicKey) {
          console.warn('Could not obtain the FNI web-push application key:', keyData?.error || keyError?.message);
          return false;
        }
        const padding = '='.repeat((4 - (keyData.publicKey.length % 4)) % 4);
        const raw = atob((keyData.publicKey + padding).replace(/-/g, '+').replace(/_/g, '/'));
        const applicationServerKey = Uint8Array.from(raw, char => char.charCodeAt(0));
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as BufferSource,
        });
      }
      const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
        body: {
          action: 'register',
          subscription: subscription.toJSON(),
          device: navigator.userAgent,
          platform: (navigator as any).userAgentData?.platform || navigator.platform || 'Web',
        },
      });
      if (error || !data?.success) {
        console.warn('Could not refresh the saved FNI push subscription:', data?.error || error?.message);
        return false;
      }
      return true;
    } catch (error) {
      console.warn('Could not restore browser push subscription:', error);
      return false;
    }
  }

  private static async registerNativeToken(userId: string): Promise<string> {
    return new Promise(async (resolve, reject) => {
      let settled = false;
      let registrationListener: { remove: () => Promise<void> } | undefined;
      let errorListener: { remove: () => Promise<void> } | undefined;
      const cleanup = async () => {
        await registrationListener?.remove();
        await errorListener?.remove();
      };
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        void cleanup();
        reject(new Error('Android did not return an FCM device token. Check the Firebase Android configuration and try again.'));
      }, 20000);
      try {
        await this.initializeNativeChannels();
        registrationListener = await PushNotifications.addListener('registration', async ({ value }) => {
          if (settled) return;
          try {
            await saveNativeToken(userId, value);
            settled = true;
            window.clearTimeout(timer);
            await cleanup();
            resolve(value);
          } catch (error) {
            settled = true;
            window.clearTimeout(timer);
            await cleanup();
            reject(error);
          }
        });
        errorListener = await PushNotifications.addListener('registrationError', async (error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          await cleanup();
          reject(new Error((error as any)?.error || 'Android push registration failed. Verify Firebase setup.'));
        });
        await PushNotifications.register();
      } catch (error) {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          await cleanup();
          reject(error);
        }
      }
    });
  }

  static async getDiagnosticStatus(userId?: string): Promise<PushDiagnosticStatus> {
    const isAndroid = isNativeAndroid();
    const isApple = isAppleMobileWeb();
    const isApplePwa = isAppleHomeScreenApp();
    const isPwa = isApplePwa || (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches === true);
    const hasSW = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    const hasPM = typeof window !== 'undefined' && 'PushManager' in window;
    const hasNotif = typeof window !== 'undefined' && 'Notification' in window;
    const isHttps = typeof window !== 'undefined' && window.isSecureContext;

    let permission: NotificationPermission | 'unsupported' = 'unsupported';
    if (isAndroid) {
      try {
        const p = await PushNotifications.checkPermissions();
        permission = p.receive === 'granted' ? 'granted' : p.receive === 'denied' ? 'denied' : 'default';
      } catch {
        permission = 'default';
      }
    } else if (hasNotif) {
      permission = Notification.permission;
    }

    const isSupported = this.isPushSupported();
    let isSubscribed = false;
    try {
      isSubscribed = await this.hasActiveSubscription(userId);
    } catch {}

    let actionRequired: PushDiagnosticStatus['actionRequired'] = 'enable';
    const supportMessage = this.getSupportMessage();

    if (isSubscribed && permission === 'granted') {
      actionRequired = 'active';
    } else if (isApple && !isApplePwa) {
      actionRequired = 'install_pwa';
    } else if (permission === 'denied') {
      actionRequired = 'open_settings';
    } else if (!isSupported) {
      actionRequired = 'unsupported';
    } else {
      actionRequired = 'enable';
    }

    return {
      isAndroidNative: isAndroid,
      isAppleDevice: isApple,
      isAppleHomeScreen: isApplePwa,
      isStandalone: isPwa,
      isHttps,
      hasServiceWorker: hasSW,
      hasPushManager: hasPM,
      hasNotification: hasNotif,
      permission,
      isSupported,
      isSubscribed,
      supportMessage,
      actionRequired,
    };
  }

  static async hasActiveSubscription(userId?: string): Promise<boolean> {
    if (isNativeAndroid()) {
      return Boolean(
        userId &&
        localStorage.getItem(`${STORAGE_KEYS.TOKEN_PREFIX}${userId}`) &&
        this.getPreferences(userId).pushEnabled
      );
    }
    if (!this.isPushSupported()) return false;
    try {
      const registration = await navigator.serviceWorker.ready;
      return Boolean(await registration.pushManager.getSubscription());
    } catch {
      return false;
    }
  }

  static async requestPermissionAndRegister(
    userId: string,
    _role: string = 'tutor'
  ): Promise<{ success: boolean; token?: string; error?: string; actionRequired?: string }> {
    try {
      if (isNativeAndroid()) {
        let permission = await PushNotifications.checkPermissions();
        if (permission.receive !== 'granted') permission = await PushNotifications.requestPermissions();
        if (permission.receive !== 'granted') {
          return {
            success: false,
            error: 'Notification permission was not granted. Enable notifications for FNI Cells Connect in Android Settings.',
            actionRequired: 'open_settings',
          };
        }
        const token = await this.registerNativeToken(userId);
        return { success: true, token };
      }

      if (isAppleMobileWeb() && !isAppleHomeScreenApp()) {
        return {
          success: false,
          error: 'On iPhone and iPad, Apple Web Push requires adding FNI Cells Connect to your Home Screen. Tap Share (square with arrow) at the bottom of Safari and select "Add to Home Screen".',
          actionRequired: 'install_pwa',
        };
      }

      if (!this.isPushSupported()) {
        return {
          success: false,
          error: this.getSupportMessage() || 'Background push is unavailable on this browser. In-app alerts remain available.',
          actionRequired: 'unsupported',
        };
      }

      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        return {
          success: false,
          error: isAppleMobileWeb()
            ? 'Notifications are blocked in iPhone Settings. Open Settings > Notifications > FNI Cells and enable "Allow Notifications".'
            : 'Notifications are blocked in browser settings. Enable notification permission in your browser address bar settings.',
          actionRequired: 'open_settings',
        };
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        return {
          success: false,
          error: permission === 'denied'
            ? 'Notification permission was denied. Allow notifications in device or browser settings.'
            : 'Notification permission was not granted.',
          actionRequired: permission === 'denied' ? 'open_settings' : 'enable',
        };
      }

      const registration = await this.registerServiceWorker();
      try { await registration.update(); } catch {}
      await navigator.serviceWorker.ready;

      const { data: keyData, error: keyError } = await supabase.functions.invoke(FUNCTION_NAME, {
        body: { action: 'get_public_key' },
      });
      if (keyError || !keyData?.publicKey) {
        throw new Error(keyData?.error || keyError?.message || 'Push server key is not available. Please try again.');
      }

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const applicationServerKey = urlBase64ToUint8Array(keyData.publicKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as BufferSource,
        });
      }

      const { data: registerData, error: registerError } = await supabase.functions.invoke(FUNCTION_NAME, {
        body: {
          action: 'register',
          subscription: subscription.toJSON(),
          device: isAppleHomeScreenApp() ? 'iPhone / iPad (FNI Home Screen App)' : navigator.userAgent,
          platform: isAppleMobileWeb() ? 'iOS PWA' : ((navigator as any).userAgentData?.platform || navigator.platform || 'Web'),
        },
      });

      if (registerError || !registerData?.success) {
        throw new Error(registerData?.error || registerError?.message || 'Could not register push subscription with FNI server.');
      }

      // Verify the subscription was created and is active
      const verifiedSub = await registration.pushManager.getSubscription();
      if (!verifiedSub) {
        throw new Error('Device push subscription could not be confirmed.');
      }

      this.setPreferences(userId, { pushEnabled: true });
      return { success: true, token: 'web-push-subscription' };
    } catch (error: any) {
      return { success: false, error: error?.message || 'Unable to enable push notifications.' };
    }
  }

  static async unregisterDeviceToken(userId: string): Promise<void> {
    try {
      if (isNativeAndroid()) {
        const token = localStorage.getItem(`${STORAGE_KEYS.TOKEN_PREFIX}${userId}`);
        if (token) {
          await supabase.functions.invoke(FUNCTION_NAME, { body: { action: 'unregister', token, kind: 'fcm' } });
          localStorage.removeItem(`${STORAGE_KEYS.TOKEN_PREFIX}${userId}`);
        }
        this.setPreferences(userId, { pushEnabled: false });
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const { error } = await supabase.functions.invoke(FUNCTION_NAME, {
          body: { action: 'unregister', endpoint: subscription.endpoint },
        });
        if (error) console.warn('Could not remove the server-side push subscription:', error.message);
        await subscription.unsubscribe();
      }
      this.setPreferences(userId, { pushEnabled: false });
    } catch (error) {
      console.warn('Could not unregister push device:', error);
    }
  }

  static async sendTestPush(): Promise<{ success: boolean; sent?: number; error?: string }> {
    try {
      const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
        body: { action: 'test_push' },
      });
      if (error || !data) return { success: false, error: data?.error || error?.message || 'Could not send a test push notification.' };
      if (Number(data.sent || 0) < 1) return { success: false, error: data.error || data.message || 'No active push registration was found for this device.' };
      return { success: true, sent: Number(data.sent) };
    } catch (error: any) {
      return { success: false, error: error?.message || 'Test push failed.' };
    }
  }

  static getPendingNotificationClick(): any {
    const data = pendingClickData;
    pendingClickData = null;
    return data;
  }

  static async initializeNativeChannels(): Promise<void> {
    if (!isNativeAndroid()) return;
    try {
      await PushNotifications.createChannel({
        id: 'fni_updates',
        name: 'General FNI Notifications',
        description: 'Messages, group chats, announcements, events, reports, and system updates',
        importance: 5,
        visibility: 1, // VISIBILITY_PUBLIC: Show on lock screen
        sound: 'default',
        vibration: true,
        lights: true,
        lightColor: '#C6A45A',
      });
      await PushNotifications.createChannel({
        id: 'fni_calls',
        name: 'FNI Calls & Meetings',
        description: 'Incoming voice and video calls, missed calls, and live fellowship meetings',
        importance: 5,
        visibility: 1, // VISIBILITY_PUBLIC: Show on lock screen
        sound: 'default',
        vibration: true,
        lights: true,
        lightColor: '#C6A45A',
      });
      await FniAndroid.createIncomingCallChannel();
    } catch (e) {
      console.warn('Could not initialize native Android notification channels:', e);
    }
  }

  static async setupForegroundListener(
    onReceive: (payload: { title: string; body: string; data?: any }) => void
  ): Promise<(() => void) | null> {
    if (isNativeAndroid()) {
      const received = await PushNotifications.addListener('pushNotificationReceived', notification => {
        onReceive({ title: notification.title || 'FNI Cells Connect', body: notification.body || '', data: notification.data });
      });
      const action = await PushNotifications.addListener('pushNotificationActionPerformed', event => {
        const payload = event.notification.data || {};
        pendingClickData = payload;
        window.dispatchEvent(new CustomEvent('fni-native-push-click', { detail: payload }));
      });
      return () => { void received.remove(); void action.remove(); };
    }
    return null;
  }

  static async openDeviceNotificationSettings(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (isNativeAndroid()) {
      try {
        // Ensure Android has a dedicated incoming-call channel before opening
        // Settings so the user can configure it even before the first call.
        await FniAndroid.createIncomingCallChannel().catch(() => {});
        await FniAndroid.openNotificationSettings();
      } catch (error) {
        console.warn('Could not open Android notification settings:', error);
        await FniAndroid.openAppSettings().catch(() => {
          alert('Open Android Settings > Apps > FNI Cells Connect > Notifications.');
        });
      }
    } else if (isAppleMobileWeb()) {
      alert('To configure notification sounds and banners on iPhone, open Settings > Notifications > FNI Cells.');
    } else {
      alert('To manage notification sound and banner permissions, click the lock or tune icon in your browser address bar next to the URL and ensure Notifications is set to "Allow".');
    }
  }

  static async openAndroidAppPermissionsSettings(): Promise<void> {
    if (!isNativeAndroid()) return;
    await FniAndroid.openAppSettings();
  }

  static async openFullScreenIntentSettings(): Promise<void> {
    if (!isNativeAndroid()) return;
    await FniAndroid.openFullScreenIntentSettings();
  }

  static async requestAndroidRuntimePermissions(): Promise<AndroidPermissionSnapshot | null> {
    if (!isNativeAndroid()) return null;
    return FniAndroid.requestRuntimePermissions();
  }

  static async getAndroidPermissionStatus(): Promise<AndroidPermissionSnapshot | null> {
    if (!isNativeAndroid()) return null;
    return FniAndroid.getPermissionStatus();
  }

  static getChannelInfo(): Array<{ id: string; name: string; description: string; importance: string }> {
    return [
      {
        id: 'fni_updates',
        name: 'General FNI Notifications',
        description: 'Messages, group chats, announcements, events, reports, and system updates',
        importance: 'High (Sound & Banner)',
      },
      {
        id: 'fni_calls',
        name: 'FNI Calls & Meetings',
        description: 'Incoming voice and video calls, missed calls, and live fellowship meetings',
        importance: 'Urgent / High (Ringing Sound & Vibration)',
      },
    ];
  }

  static showLocalNotification(
    title: string,
    options: { body: string; tag?: string; data?: any }
  ): boolean {
    if (isNativeAndroid()) return false;
    if (!this.isPushSupported() || Notification.permission !== 'granted') return false;
    try {
      navigator.serviceWorker.ready.then(registration => registration.showNotification(title, {
        body: options.body,
        icon: `${import.meta.env.BASE_URL}fni-official-logo.jpg`,
        badge: `${import.meta.env.BASE_URL}logo.svg`,
        tag: options.tag || `fni-${Date.now()}`,
        data: options.data || {},
      })).catch(error => console.warn('Could not display browser notification:', error));
      return true;
    } catch (error) {
      console.warn('Error displaying browser notification:', error);
      return false;
    }
  }
}
