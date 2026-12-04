export type PortalDevice = 'ios' | 'android' | 'web';

/** The device sets visual conventions only. Viewport width still sets layout. */
export function getPortalDevice(nativePlatform: string, userAgent: string, touchPoints: number): PortalDevice {
  if (nativePlatform === 'ios' || nativePlatform === 'android') return nativePlatform;
  if (/Android/i.test(userAgent)) return 'android';
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1)) return 'ios';
  return 'web';
}
