import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Language } from './lib/i18n';
import { isConanSfxEnabled, playConanChime, setConanSfxEnabled } from './lib/conanSfx';
import { getVerifiedCloudUid, updateUserPreferencesInCloud } from './lib/firestoreVault';
import { safeStorageGet, safeStorageSet } from './lib/storage';
import {
  DEFAULT_SCREEN_PREFS,
  ScreenDimensionsConfig,
  applyScreenPrefsToDocument,
  loadScreenPrefs,
  sanitizeScreenPrefs,
  saveScreenPrefs,
} from './lib/screenPrefs';

type Theme = 'light' | 'dark';
export type LayoutPreference = 'auto' | 'phone' | 'desktop';

const LAYOUT_PREF_KEY = 'conan_layout_mode';

export function detectMobileDeviceLayout(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const smallViewport = window.matchMedia('(max-width: 767px)').matches;
    const coarseTablet =
      window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 1024;
    return smallViewport || coarseTablet;
  } catch {
    return window.innerWidth <= 767;
  }
}

function readInitialLayoutPreference(): LayoutPreference {
  const saved = safeStorageGet(LAYOUT_PREF_KEY);
  if (saved === 'auto' || saved === 'phone' || saved === 'desktop') {
    return saved;
  }
  return 'auto';
}

function resolvePhoneMode(pref: LayoutPreference, detectedMobile: boolean): boolean {
  if (pref === 'phone') return true;
  if (pref === 'desktop') return false;
  return detectedMobile;
}

interface AppContextType {
  theme: Theme;
  language: Language;
  phoneMode: boolean;
  layoutPreference: LayoutPreference;
  detectedMobile: boolean;
  soundEnabled: boolean;
  screenPrefs: ScreenDimensionsConfig;
  setTheme: (theme: Theme) => void;
  setLanguage: (lang: Language) => void;
  setLayoutPreference: (pref: LayoutPreference) => void;
  setPhoneMode: (enabled: boolean) => void;
  updateScreenPrefs: (partial: Partial<ScreenDimensionsConfig>) => void;
  resetScreenPrefs: () => void;
  toggleTheme: () => void;
  togglePhoneMode: () => void;
  toggleSound: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = safeStorageGet('app-theme');
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });

  const [language, setLanguage] = useState<Language>(() => {
    const saved = safeStorageGet('app-lang');
    return saved === 'en' || saved === 'ar' ? saved : 'ar';
  });

  const [detectedMobile, setDetectedMobile] = useState<boolean>(() => detectMobileDeviceLayout());
  const [layoutPreference, setLayoutPreferenceState] = useState<LayoutPreference>(() =>
    readInitialLayoutPreference()
  );

  const phoneMode = resolvePhoneMode(layoutPreference, detectedMobile);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isConanSfxEnabled());
  const [screenPrefs, setScreenPrefs] = useState<ScreenDimensionsConfig>(() => loadScreenPrefs());
  const skipNextCloudPrefPushRef = useRef(false);
  const prefSyncTimerRef = useRef<number | null>(null);

  // Continuously detect desktop vs mobile viewport/pointer changes automatically
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      setDetectedMobile(detectMobileDeviceLayout());
    };
    syncViewport();

    const mqWidth = window.matchMedia('(max-width: 767px)');
    const mqPointer = window.matchMedia('(pointer: coarse)');

    mqWidth.addEventListener?.('change', syncViewport);
    mqPointer.addEventListener?.('change', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      mqWidth.removeEventListener?.('change', syncViewport);
      mqPointer.removeEventListener?.('change', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  useEffect(() => {
    const onCloudProfileSync = (e: Event) => {
      const detail = (e as CustomEvent<{ language?: Language; phoneMode?: boolean }>).detail;
      if (!detail) return;
      skipNextCloudPrefPushRef.current = true;
      if (detail.language === 'ar' || detail.language === 'en') {
        setLanguage(detail.language);
      }
      // Note: Do NOT overwrite automatic per-device layout detection on cloud sign-in,
      // so signing in on Desktop never forces Desktop layout onto a Phone (or vice versa).
      window.setTimeout(() => {
        skipNextCloudPrefPushRef.current = false;
      }, 150);
    };
    window.addEventListener('conan-cloud-profile-sync', onCloudProfileSync);
    return () => window.removeEventListener('conan-cloud-profile-sync', onCloudProfileSync);
  }, []);

  useEffect(() => {
    safeStorageSet('app-theme', theme);
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    safeStorageSet('app-lang', language);
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    safeStorageSet(LAYOUT_PREF_KEY, layoutPreference);
    safeStorageSet('conan_phone_mode', String(phoneMode));
    document.documentElement.dataset.phoneMode = phoneMode ? 'true' : 'false';
    document.documentElement.dataset.layoutPreference = layoutPreference;
  }, [layoutPreference, phoneMode]);

  useEffect(() => {
    saveScreenPrefs(screenPrefs);
    applyScreenPrefsToDocument(screenPrefs, phoneMode);
  }, [screenPrefs, phoneMode]);

  useEffect(() => {
    if (skipNextCloudPrefPushRef.current) return;
    const uid = getVerifiedCloudUid();
    if (!uid) return;
    if (prefSyncTimerRef.current) {
      window.clearTimeout(prefSyncTimerRef.current);
    }
    prefSyncTimerRef.current = window.setTimeout(() => {
      void updateUserPreferencesInCloud(uid, { language, phoneMode }).catch(() => {
        /* non-blocking preference sync */
      });
    }, 1500);
    return () => {
      if (prefSyncTimerRef.current) {
        window.clearTimeout(prefSyncTimerRef.current);
      }
    };
  }, [language, phoneMode]);

  useEffect(() => {
    setConanSfxEnabled(soundEnabled);
  }, [soundEnabled]);

  const setLayoutPreference = useCallback((pref: LayoutPreference) => {
    setLayoutPreferenceState(pref);
  }, []);

  const setPhoneMode = useCallback((enabled: boolean) => {
    setLayoutPreferenceState(enabled ? 'phone' : 'desktop');
  }, []);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const togglePhoneMode = useCallback(() => {
    const currentIsMobile = detectMobileDeviceLayout();
    const currentlyPhone = resolvePhoneMode(layoutPreference, currentIsMobile);
    const nextPhone = !currentlyPhone;
    // If toggling back to the device's natural layout, return to 'auto' so future resizes adapt automatically
    if (nextPhone === currentIsMobile) {
      setLayoutPreferenceState('auto');
    } else {
      setLayoutPreferenceState(nextPhone ? 'phone' : 'desktop');
    }
  }, [layoutPreference]);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setConanSfxEnabled(next);
      if (next) {
        playConanChime(true);
      }
      return next;
    });
  };

  const updateScreenPrefs = useCallback((partial: Partial<ScreenDimensionsConfig>) => {
    setScreenPrefs((prev) => sanitizeScreenPrefs({ ...prev, ...partial }));
  }, []);

  const resetScreenPrefs = useCallback(() => {
    setScreenPrefs({ ...DEFAULT_SCREEN_PREFS });
  }, []);

  return (
    <AppContext.Provider
      value={{
        theme,
        language,
        phoneMode,
        layoutPreference,
        detectedMobile,
        soundEnabled,
        screenPrefs,
        setTheme,
        setLanguage,
        setLayoutPreference,
        setPhoneMode,
        updateScreenPrefs,
        resetScreenPrefs,
        toggleTheme,
        togglePhoneMode,
        toggleSound,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}
