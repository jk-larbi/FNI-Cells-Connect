import React from 'react';
import ReactDOM from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App';
import { getPortalDevice } from './utils/portalDevice';
import './index.css';
import './components/layout/fniDesignSystem.css';
import './components/layout/fniTutorNavigationReadability.css';
import './components/layout/fniDarkModeOverrides.css';
import './components/layout/fniAllScreensThemeConsistency.css';
import './components/layout/fniContrastReadability.css';
import './components/dashboard/ministryOverviewResponsive.css';
import './components/layout/portalDarkTheme.css';
import './components/layout/portalDeviceLayout.css';
import './components/admin/adminReportReference.css';
import './components/layout/fniAdminAllScreensReportsLanguage.css';
import './components/layout/fniDarkModeFinal.css';
import './styles/design-tokens.css';
import './components/layout/fniNavigationRedesign.css';
import './components/layout/fniGlobalContrastOverrides.css';

document.documentElement.dataset.fniDevice = getPortalDevice(
  Capacitor.getPlatform(), navigator.userAgent, navigator.maxTouchPoints,
);

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
// Register the app-shell service worker on every web install, not only after
// a user enables push notifications. This enables reliable app updates and
// the cached offline shell when FNI is added to an iPhone Home Screen.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const registerFniServiceWorker = () => {
    const baseUrl = import.meta.env.BASE_URL || '/';
    void navigator.serviceWorker.register(`${baseUrl}sw.js`, {
      scope: baseUrl,
      updateViaCache: 'none',
    }).catch(error => {
      console.warn('[FNI] Service worker registration was not available:', error);
    });
  };

  if (document.readyState === 'complete') {
    registerFniServiceWorker();
  } else {
    window.addEventListener('load', registerFniServiceWorker, { once: true });
  }
}
