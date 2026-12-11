import React, { createContext, useContext, useEffect, useState } from 'react';
import { Language } from './lib/i18n';
import { isConanSfxEnabled, playConanChime, setConanSfxEnabled } from './lib/conanSfx';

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
    const saved = localStorage.getItem('app-theme');
    return (saved as Theme) || 'dark';
  });
  
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('app-lang');
    return (saved as Language) || 'ar';
  });

  const [phoneMode, setPhoneMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('conan_phone_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isConanSfxEnabled());

  useEffect(() => {
    localStorage.setItem('app-theme', theme);
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(theme);
    // document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('app-lang', language);
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem('conan_phone_mode', String(phoneMode));
    } catch {
      /* ignore storage errors */
    }
    document.documentElement.dataset.phoneMode = phoneMode ? 'true' : 'false';
  }, [phoneMode]);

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
