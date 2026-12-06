import { Capacitor } from '@capacitor/core';
import { FniAndroid } from './androidNativeBridge';

export interface AppUpdateManifest {
  appId: string;
  appName: string;
  latestVersion: string;
  versionCode: number;
  releaseDate: string;
  apkUrl: string;
  sha256?: string;
  apkSize?: string;
  minSupportedVersion?: string;
  isMandatory?: boolean;
  releaseNotes: string[];
}

export type UpdateCheckStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'update-available'
  | 'downloading'
  | 'verifying'
  | 'ready-to-install'
  | 'download-failed'
  | 'error';

export interface DownloadProgress {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
}

const MANIFEST_URLS = [
  // Always ask GitHub for the current release first. The Pages manifests can
  // lag behind a release because the APK workflow publishes its manifest as a
  // release asset; checking those static files first can hide newer APKs.
  'https://api.github.com/repos/jk-larbi/FNI-Cells-Connect/releases/latest',
  // Fallbacks for temporary GitHub API outages or web-only deployments.
  'https://jk-larbi.github.io/FNI-Cells-Connect/fni-app-update.json',
  'https://jk-larbi.github.io/FNI-Cells-Connect/fni-cells-update.json',
  '/fni-app-update.json',
  '/fni-cells-update.json',
];

const LAST_CHECK_KEY = 'fni_last_update_check_timestamp';
const CACHED_MANIFEST_KEY = 'fni_cached_update_manifest';
const REMIND_LATER_PREFIX = 'fni_remind_later_';
const CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 hours
const REMIND_LATER_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

export class AppUpdateService {
  private static status: UpdateCheckStatus = 'idle';
  private static progress: DownloadProgress | null = null;
  private static cachedManifest: AppUpdateManifest | null = null;
  private static listeners: Set<(status: UpdateCheckStatus, manifest?: AppUpdateManifest | null) => void> = new Set();
  private static progressListeners: Set<(progress: DownloadProgress) => void> = new Set();
  private static nativeDownloadId: number | null = null;

  private static normalizeDownloadId(value: unknown): number | null {
    const parsed = typeof value === 'number' ? value : Number(String(value ?? '').trim());
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }

  private static clearPendingDownload(): void {
    this.nativeDownloadId = null;
    try {
      localStorage.removeItem('fni_pending_apk_download_id');
      localStorage.removeItem('fni_pending_apk_version');
      localStorage.removeItem('fni_pending_apk_sha256');
    } catch {}
  }

  // ---------------------------------------------------------------------------
  // 1. VERSION UTILITIES & SEMVER COMPARISON
  // ---------------------------------------------------------------------------
  static getInstalledVersion(): string {
    const envVersion = (import.meta as any).env?.VITE_ANDROID_APP_VERSION;
    if (envVersion && typeof envVersion === 'string') {
      return envVersion.replace(/^v/, '');
    }
    return '1.0.1';
  }

  static isAndroidPlatform(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
        return true;
      }
    } catch {}
    const ua = (navigator.userAgent || navigator.vendor || '').toLowerCase();
    return ua.includes('android');
  }

  static isNativeCapacitor(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  }

  static semverCompare(v1: string, v2: string): number {
    const clean1 = v1.replace(/^v/, '').split('-')[0].trim();
    const clean2 = v2.replace(/^v/, '').split('-')[0].trim();

    const parts1 = clean1.split('.').map(p => parseInt(p, 10) || 0);
    const parts2 = clean2.split('.').map(p => parseInt(p, 10) || 0);

    const len = Math.max(parts1.length, parts2.length);
    for (let i = 0; i < len; i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;
      if (p1 > p2) return 1;
      if (p1 < p2) return -1;
    }
    return 0;
  }

  static isUpdateAvailable(manifest: AppUpdateManifest): boolean {
    const installed = this.getInstalledVersion();
    return this.semverCompare(manifest.latestVersion, installed) > 0;
  }

  static isMandatoryUpdate(manifest: AppUpdateManifest): boolean {
    if (manifest.isMandatory) return true;
    if (manifest.minSupportedVersion) {
      const installed = this.getInstalledVersion();
      return this.semverCompare(manifest.minSupportedVersion, installed) > 0;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // 2. STATUS SUBSCRIBERS
  // ---------------------------------------------------------------------------
  static subscribe(listener: (status: UpdateCheckStatus, manifest?: AppUpdateManifest | null) => void): () => void {
    this.listeners.add(listener);
    listener(this.status, this.cachedManifest);
    return () => this.listeners.delete(listener);
  }

  static subscribeProgress(listener: (progress: DownloadProgress) => void): () => void {
    this.progressListeners.add(listener);
    if (this.progress) listener(this.progress);
    return () => this.progressListeners.delete(listener);
  }

  private static notifyStatus(status: UpdateCheckStatus, manifest?: AppUpdateManifest | null) {
    this.status = status;
    this.listeners.forEach(fn => fn(status, manifest || this.cachedManifest));
  }

  private static notifyProgress(progress: DownloadProgress) {
    this.progress = progress;
    this.progressListeners.forEach(fn => fn(progress));
  }

  // ---------------------------------------------------------------------------
  // 3. MANIFEST FETCHING & AUTOMATIC CHECK
  // ---------------------------------------------------------------------------
  static async checkForUpdates(force = false): Promise<{ isAvailable: boolean; manifest: AppUpdateManifest | null }> {
    if (!force) {
      // Check rate-limiting cache (don't query server more than once every 2 hours unless forced)
      const lastCheck = localStorage.getItem(LAST_CHECK_KEY);
      if (lastCheck) {
        const timeDiff = Date.now() - parseInt(lastCheck, 10);
        if (timeDiff < CHECK_INTERVAL_MS) {
          const cached = localStorage.getItem(CACHED_MANIFEST_KEY);
          if (cached) {
            try {
              const parsed: AppUpdateManifest = JSON.parse(cached);
              this.cachedManifest = parsed;
              const available = this.isUpdateAvailable(parsed);
              this.notifyStatus(available ? 'update-available' : 'up-to-date', parsed);
              return { isAvailable: available, manifest: parsed };
            } catch {}
          }
        }
      }
    }

    this.notifyStatus('checking');

    let manifest: AppUpdateManifest | null = null;
    let fetchError: Error | null = null;

    // Try canonical manifest URLs in priority order
    for (const url of MANIFEST_URLS) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7000);

        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
          cache: 'no-cache',
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();

          // Check if GitHub Release API format vs FNI Manifest format
          if (data.tag_name && Array.isArray(data.assets)) {
            const apkAsset = data.assets.find((a: any) => a.name === 'FNI-Cells-Connect-Android.apk' || a.name.endsWith('.apk'));
            if (apkAsset) {
              const versionStr = data.tag_name.replace(/^v/, '');
              manifest = {
                appId: 'com.forerunnersnetwork.fnicellsconnect',
                appName: 'FNI Cells Connect',
                latestVersion: versionStr,
                versionCode: 1000000,
                releaseDate: data.published_at || new Date().toISOString(),
                apkUrl: apkAsset.browser_download_url,
                sha256: typeof apkAsset.digest === 'string' ? apkAsset.digest.replace(/^sha256:/i, '') : undefined,
                apkSize: apkAsset.size ? `${(apkAsset.size / (1024 * 1024)).toFixed(1)} MB` : '14.8 MB',
                releaseNotes: data.body
                  ? data.body.split('\n').map((line: string) => line.replace(/^[-*]\s*/, '').trim()).filter(Boolean)
                  : ['Latest FNI Cells Connect Android release with performance and calling enhancements.'],
              };
            }
          } else if (data.latestVersion && data.apkUrl) {
            manifest = data as AppUpdateManifest;
          }

          if (manifest) break;
        }
      } catch (err: any) {
        fetchError = err;
      }
    }

    if (!manifest) {
      this.notifyStatus('error', null);
      if (fetchError) console.warn('FNI update check failed across endpoints:', fetchError);
      return { isAvailable: false, manifest: null };
    }

    this.cachedManifest = manifest;
    localStorage.setItem(LAST_CHECK_KEY, Date.now().toString());
    localStorage.setItem(CACHED_MANIFEST_KEY, JSON.stringify(manifest));

    const isAvailable = this.isUpdateAvailable(manifest);
    this.notifyStatus(isAvailable ? 'update-available' : 'up-to-date', manifest);

    return { isAvailable, manifest };
  }

  // ---------------------------------------------------------------------------
  // 4. CALL & SUBMISSION GUARDS (NEVER INTERRUPT IN-PROGRESS MINISTERIAL WORK)
  // ---------------------------------------------------------------------------
  static isInterruptionSafe(): boolean {
    if (typeof window === 'undefined') return true;
    // Check global call flags set by ActiveVideoCallModal / ActiveVoiceCallModal
    if ((window as any).__fni_call_active) return false;
    // Check if user is currently composing or submitting reports
    if (document.querySelector('[data-fni-submitting="true"]')) return false;
    return true;
  }

  // Check if user previously dismissed this specific release with Remind Me Later
  static isDismissed(version: string): boolean {
    try {
      const dismissed = localStorage.getItem(`${REMIND_LATER_PREFIX}${version}`);
      if (!dismissed) return false;
      const timeDiff = Date.now() - parseInt(dismissed, 10);
      return timeDiff < REMIND_LATER_COOLDOWN_MS;
    } catch {
      return false;
    }
  }

  static dismissUpdate(version: string) {
    try {
      localStorage.setItem(`${REMIND_LATER_PREFIX}${version}`, Date.now().toString());
    } catch {}
  }

  // ---------------------------------------------------------------------------
  // 5. DOWNLOAD APK WITH REAL-TIME PROGRESS & INTEGRITY VERIFICATION
  // ---------------------------------------------------------------------------
  static async downloadAndInstall(
    manifest: AppUpdateManifest,
    onProgress?: (progress: DownloadProgress) => void
  ): Promise<void> {
    this.notifyStatus('downloading');
    this.notifyProgress({ percent: 0, loadedBytes: 0, totalBytes: 0 });

    try {
      // Android WebViews cannot reliably fetch GitHub's redirected release
      // asset because the final CDN response is not consistently CORS-enabled.
      // Use Android DownloadManager so the OS downloads the APK and owns the
      // completed-download notification and public Downloads file.
      if (this.isNativeCapacitor() && Capacitor.getPlatform() === 'android') {
        let downloadId = this.nativeDownloadId;
        let state: Awaited<ReturnType<typeof FniAndroid.getApkDownloadStatus>> | null = null;
        let savedId: number | null = null;
        let savedVersion: string | null = null;
        try {
          savedId = this.normalizeDownloadId(localStorage.getItem('fni_pending_apk_download_id'));
          savedVersion = localStorage.getItem('fni_pending_apk_version');
        } catch {}
        // Never carry a previous release's Android download reference into a
        // newer version check. DownloadManager IDs belong to a specific APK.
        if (savedVersion !== manifest.latestVersion) {
          this.clearPendingDownload();
          downloadId = null;
        } else if (downloadId === null) {
          downloadId = savedId;
        }
        downloadId = this.normalizeDownloadId(downloadId);
        if (downloadId !== null) {
          try {
            state = await FniAndroid.getApkDownloadStatus({ downloadId, sha256: manifest.sha256 });
            if (state.status === 'failed') {
              downloadId = null;
              state = null;
              this.clearPendingDownload();
            }
          } catch {
            // A saved DownloadManager ID can disappear after Android cleanup,
            // app reinstall, or an interrupted prior update. Start a fresh job.
            downloadId = null;
            state = null;
            this.clearPendingDownload();
          }
        }
        if (downloadId === null) {
          const filename = `FNI-Cells-Connect-v${manifest.latestVersion}-${Date.now()}.apk`;
          const started = await FniAndroid.downloadApk({ url: manifest.apkUrl, filename });
          downloadId = this.normalizeDownloadId(started?.downloadId);
          if (downloadId === null) {
            throw new Error('Android did not return a valid download reference. Open the release page and download the APK directly.');
          }
          try {
            localStorage.setItem('fni_pending_apk_download_id', String(downloadId));
            localStorage.setItem('fni_pending_apk_version', manifest.latestVersion);
            if (manifest.sha256) localStorage.setItem('fni_pending_apk_sha256', manifest.sha256);
          } catch {}
        }
        downloadId = this.normalizeDownloadId(downloadId);
        if (downloadId === null) {
          this.clearPendingDownload();
          throw new Error('The Android download reference was invalid. Please start the update again.');
        }
        this.nativeDownloadId = downloadId;
        const startedAt = Date.now();
        let completed = false;
        let recoveredMissingDownload = false;

        while (Date.now() - startedAt < 20 * 60 * 1000) {
          try {
            state = await FniAndroid.getApkDownloadStatus({
              downloadId,
              sha256: manifest.sha256,
            });
          } catch (statusError) {
            if (recoveredMissingDownload) throw statusError;
            // Android may clear a queued item while the app is suspended. Start
            // one fresh DownloadManager task instead of leaving the updater stuck.
            recoveredMissingDownload = true;
            this.clearPendingDownload();
            const retry = await FniAndroid.downloadApk({
              url: manifest.apkUrl,
              filename: `FNI-Cells-Connect-v${manifest.latestVersion}-retry-${Date.now()}.apk`,
            });
            downloadId = this.normalizeDownloadId(retry?.downloadId);
            if (downloadId === null) {
              throw new Error('Android could not create a valid download reference. Open the release page and download the APK directly.');
            }
            this.nativeDownloadId = downloadId;
            try {
              localStorage.setItem('fni_pending_apk_download_id', String(downloadId));
              localStorage.setItem('fni_pending_apk_version', manifest.latestVersion);
              if (manifest.sha256) localStorage.setItem('fni_pending_apk_sha256', manifest.sha256);
            } catch {}
            continue;
          }
          const totalBytes = Math.max(state.totalBytes || 0, 0);
          const loadedBytes = Math.max(state.downloadedBytes || 0, 0);
          const percent = totalBytes > 0 ? Math.min(Math.round((loadedBytes / totalBytes) * 100), 99) : 0;
          const progress = { percent, loadedBytes, totalBytes };
          this.notifyProgress(progress);
          onProgress?.(progress);

          if (state.status === 'successful') {
            completed = true;
            this.notifyProgress({ percent: 100, loadedBytes, totalBytes });
            break;
          }
          if (state.status === 'failed') {
            throw new Error(`Android could not download the APK (Download Manager error ${state.reason ?? 'unknown'}). Check your connection and retry.`);
          }
          await new Promise(resolve => setTimeout(resolve, 900));
        }

        if (!completed) {
          throw new Error('The APK download is taking too long. Android may have paused it; check the Downloads notification and retry.');
        }

        this.notifyStatus('verifying');
        // getApkDownloadStatus verifies the release SHA-256 in native Android
        // before allowing the system package installer to open the file.
        const install = await FniAndroid.openDownloadedApk({ downloadId });
        this.notifyStatus('ready-to-install');
        if (install.permissionRequired) {
          console.info('Android opened Install unknown apps settings. Enable permission, return to FNI, then tap Complete Installation.');
        }
        return;
      }

      // Browser/PWA fallback: let the Android browser download the APK itself.
      // Never stream a cross-origin GitHub APK through fetch in a WebView.
      if (typeof window !== 'undefined') {
        this.notifyStatus('ready-to-install');
        window.open(manifest.apkUrl, '_blank', 'noopener');
        return;
      }
      throw new Error('APK updates are only supported on Android devices.');
    } catch (err: any) {
      console.error('APK update error:', err);
      this.notifyStatus('download-failed');
      throw err;
    }
  }

  static async installDownloadedApk(): Promise<void> {
    if (!this.isNativeCapacitor()) {
      const manifest = this.cachedManifest;
      if (manifest && typeof window !== 'undefined') {
        window.open(manifest.apkUrl, '_blank', 'noopener');
        return;
      }
      throw new Error('Please check for updates again to reopen the APK download.');
    }
    if (this.nativeDownloadId === null) {
      try {
        this.nativeDownloadId = this.normalizeDownloadId(localStorage.getItem('fni_pending_apk_download_id'));
      } catch {}
    }
    this.nativeDownloadId = this.normalizeDownloadId(this.nativeDownloadId);
    if (this.nativeDownloadId === null) {
      this.clearPendingDownload();
      throw new Error('No valid Android download was found. Check for updates and download the APK again.');
    }
    let expectedSha256: string | undefined;
    try { expectedSha256 = localStorage.getItem('fni_pending_apk_sha256') || undefined; } catch {}
    const state = await FniAndroid.getApkDownloadStatus({ downloadId: this.nativeDownloadId, sha256: expectedSha256 });
    if (state.status !== 'successful') {
      throw new Error('The APK is not fully downloaded yet. Please wait for the download to finish.');
    }
    const result = await FniAndroid.openDownloadedApk({ downloadId: this.nativeDownloadId });
    if (result.permissionRequired) {
      this.notifyStatus('ready-to-install');
      return;
    }
    this.notifyStatus('ready-to-install');
  }

  static getStatus(): UpdateCheckStatus {
    return this.status;
  }

  static getCachedManifest(): AppUpdateManifest | null {
    return this.cachedManifest;
  }
}
