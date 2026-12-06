import { registerPlugin, PluginListenerHandle } from '@capacitor/core';

export interface NativeIncomingCallAction {
  callId?: string;
  callerName?: string;
  callType?: 'voice' | 'video' | string;
  action?: 'open' | 'answer' | 'decline' | string;
}

export interface AndroidPermissionSnapshot {
  camera: boolean;
  microphone: boolean;
  coarseLocation: boolean;
  fineLocation: boolean;
  notifications: boolean;
  fullScreenCalls: boolean;
  notificationsEnabled: boolean;
}

interface FniAndroidPlugin {
  requestRuntimePermissions(): Promise<AndroidPermissionSnapshot>;
  requestCallAudioPermissions(): Promise<AndroidPermissionSnapshot>;
  requestCallVideoPermissions(): Promise<AndroidPermissionSnapshot>;
  getPermissionStatus(): Promise<AndroidPermissionSnapshot>;
  createIncomingCallChannel(): Promise<void>;
  downloadApk(options: { url: string; filename: string }): Promise<{ downloadId: number }>;
  getApkDownloadStatus(options: { downloadId: number; sha256?: string }): Promise<{ status: string; downloadedBytes: number; totalBytes: number; reason?: number; sha256Verified?: boolean }>;
  openDownloadedApk(options: { downloadId: number }): Promise<{ permissionRequired: boolean }>;
  openAppSettings(): Promise<void>;
  openNotificationSettings(): Promise<void>;
  openFullScreenIntentSettings(): Promise<void>;
  getPendingIncomingCall(): Promise<NativeIncomingCallAction>;
  addListener(
    eventName: 'incomingCallAction',
    listener: (payload: NativeIncomingCallAction) => void,
  ): Promise<PluginListenerHandle>;
}

export const FniAndroid = registerPlugin<FniAndroidPlugin>('FniAndroid');
