import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Language } from './lib/i18n';
import { isConanSfxEnabled, playConanChime, setConanSfxEnabled } from './lib/conanSfx';
import { getVerifiedCloudUid, updateUserPreferencesInCloud } from './lib/firestoreVault';
import { safeStorageGet, safeStorageSet } from './lib/storage';

type Theme = 'light' | 'dark';

interface AppContextType {
  theme: Theme;
  language: Language;
  phoneMode: boolean;
  soundEnabled: boolean;
  setTheme: (theme: Theme) => void;
  setLanguage: (lang: Language) => void;
  setPhoneMode: (enabled: boolean) => void;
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

  const [phoneMode, setPhoneMode] = useState<boolean>(() => {
    return safeStorageGet('conan_phone_mode') === 'true';
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isConanSfxEnabled());
  const skipNextCloudPrefPushRef = useRef(false);
  const prefSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onCloudProfileSync = (e: Event) => {
      const detail = (e as CustomEvent<{ language?: Language; phoneMode?: boolean }>).detail;
      if (!detail) return;
      skipNextCloudPrefPushRef.current = true;
      if (detail.language === 'ar' || detail.language === 'en') {
        setLanguage(detail.language);
      }
      if (typeof detail.phoneMode === 'boolean') {
        setPhoneMode(detail.phoneMode);
      }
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
    safeStorageSet('conan_phone_mode', String(phoneMode));
    document.documentElement.dataset.phoneMode = phoneMode ? 'true' : 'false';
  }, [phoneMode]);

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

  const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  const togglePhoneMode = () => setPhoneMode(prev => !prev);
  const toggleSound = () => {
    setSoundEnabled(prev => {
      const next = !prev;
      setConanSfxEnabled(next);
      if (next) {
        playConanChime(true);
      }
      return next;
    });
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        language,
        phoneMode,
        soundEnabled,
        setTheme,
        setLanguage,
        setPhoneMode,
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
