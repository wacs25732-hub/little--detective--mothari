import { safeStorageGetJson, safeStorageSetJson } from './storage';

export type ScreenWidthPreset = 'auto' | '360' | '390' | '430' | '480' | 'full' | 'custom';
export type DesktopWidthPreset = 'default' | 'compact' | 'wide' | 'full';
export type UiDensity = 'compact' | 'balanced' | 'spacious';
export type CornerStyle = 'crisp' | 'smooth' | 'round';
export type FontPreset = 'editorial' | 'alexandria' | 'changa' | 'cairo' | 'tajawal';
export type SmartDisplayProfileKey = 'night' | 'dense' | 'comfort' | 'immersive';

export interface ScreenDimensionsConfig {
  /** Preset key for Phone Mode width */
  phoneWidthPreset: ScreenWidthPreset;
  /** Custom Phone Mode max-width in px (320..560) */
  phoneCustomWidth: number;
  /** Whether to use full edge-to-edge width on Phone Mode */
  phoneFullWidth: boolean;
  /** UI / text scale percentage (85..120) */
  uiScale: number;
  /** Extra horizontal padding inside content area in px (0..24) */
  sidePadding: number;
  /** Extra top offset in px for notches / Dynamic Island (0..40) */
  safeTopOffset: number;
  /** Extra bottom offset in px for gesture bars (0..36) */
  safeBottomOffset: number;
  /** Show subtle phone frame border/shadow when previewing Phone Mode on desktop */
  desktopBezelFrame: boolean;
  /** Content width preset in Desktop Mode */
  desktopWidthPreset: DesktopWidthPreset;
  /** Layout vertical & card density */
  density: UiDensity;
  /** Global card & container border radius style */
  cornerStyle: CornerStyle;
  /** Auto-hide bottom app dock while scrolling down in Phone Mode */
  autoHideDock: boolean;
  /** Reduce motion & blur effects to save battery on older phones */
  batterySaver: boolean;
  /** Warm amber eye-comfort tint overlay for night viewing */
  eyeComfort: boolean;
  /** Screen dimmer percentage (60..100, 100 = no dimming) */
  screenDimmer: number;
  /** Preferred UI / Arabic font family */
  fontPreset: FontPreset;
}

export const SCREEN_PREFS_STORAGE_KEY = 'conan_screen_prefs_v1';

export const DEFAULT_SCREEN_PREFS: ScreenDimensionsConfig = {
  phoneWidthPreset: 'auto',
  phoneCustomWidth: 430,
  phoneFullWidth: false,
  uiScale: 100,
  sidePadding: 0,
  safeTopOffset: 0,
  safeBottomOffset: 0,
  desktopBezelFrame: true,
  desktopWidthPreset: 'default',
  density: 'balanced',
  cornerStyle: 'smooth',
  autoHideDock: false,
  batterySaver: false,
  eyeComfort: false,
  screenDimmer: 100,
  fontPreset: 'editorial',
};

export const FONT_PRESETS: Array<{
  key: FontPreset;
  labelAr: string;
  labelEn: string;
  sampleAr: string;
  fontFamily: string;
}> = [
  {
    key: 'editorial',
    labelAr: 'توزيع متوازن',
    labelEn: 'Balanced Mix',
    sampleAr: 'أبجد 123',
    fontFamily: '"Alexandria", "Cairo", sans-serif',
  },
  {
    key: 'changa',
    labelAr: 'تشانغا + تجوّل',
    labelEn: 'Changa Mix',
    sampleAr: 'أبجد 123',
    fontFamily: '"Changa", "Tajawal", sans-serif',
  },
  {
    key: 'cairo',
    labelAr: 'كايرو + Plex',
    labelEn: 'Cairo Mix',
    sampleAr: 'أبجد 123',
    fontFamily: '"Cairo", "IBM Plex Sans Arabic", sans-serif',
  },
  {
    key: 'tajawal',
    labelAr: 'إسكندرية + تجوّل',
    labelEn: 'Tajawal Mix',
    sampleAr: 'أبجد 123',
    fontFamily: '"Tajawal", "Alexandria", sans-serif',
  },
];

export interface PhonePresetOption {
  key: Exclude<ScreenWidthPreset, 'custom'>;
  width: number | 'full';
  labelAr: string;
  labelEn: string;
  hintAr: string;
  hintEn: string;
}

export const PHONE_WIDTH_PRESETS: PhonePresetOption[] = [
  {
    key: 'auto',
    width: 430,
    labelAr: 'تلقائي',
    labelEn: 'Auto',
    hintAr: 'مناسب تلقائياً',
    hintEn: 'Auto fit',
  },
  {
    key: '360',
    width: 360,
    labelAr: 'صغير',
    labelEn: 'Compact',
    hintAr: '360px',
    hintEn: '360px',
  },
  {
    key: '390',
    width: 390,
    labelAr: 'قياسي',
    labelEn: 'Standard',
    hintAr: '390px',
    hintEn: '390px',
  },
  {
    key: '430',
    width: 430,
    labelAr: 'برو ماكس',
    labelEn: 'Pro Max',
    hintAr: '430px',
    hintEn: '430px',
  },
  {
    key: '480',
    width: 480,
    labelAr: 'واسع',
    labelEn: 'Wide',
    hintAr: '480px',
    hintEn: '480px',
  },
  {
    key: 'full',
    width: 'full',
    labelAr: 'كامل',
    labelEn: 'Full',
    hintAr: '100%',
    hintEn: '100%',
  },
];

export const SMART_DISPLAY_PROFILES: Array<{
  key: SmartDisplayProfileKey;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  patch: Partial<ScreenDimensionsConfig>;
}> = [
  {
    key: 'night',
    labelAr: 'مشاهدة ليلية',
    labelEn: 'Night Viewing',
    descAr: 'دفء للعين وخفت مريح',
    descEn: 'Warm tint + gentle dim',
    patch: {
      eyeComfort: true,
      screenDimmer: 84,
      batterySaver: false,
      density: 'balanced',
    },
  },
  {
    key: 'dense',
    labelAr: 'محتوى أكثر',
    labelEn: 'More Content',
    descAr: 'حجم أصغر لعرض حلقات أكثر',
    descEn: 'Compact scale & spacing',
    patch: {
      uiScale: 90,
      density: 'compact',
      sidePadding: 0,
      autoHideDock: true,
    },
  },
  {
    key: 'comfort',
    labelAr: 'مريح للعين',
    labelEn: 'Easy Reading',
    descAr: 'خط أكبر وتباعد مريح',
    descEn: 'Larger text & breathing room',
    patch: {
      uiScale: 110,
      density: 'spacious',
      cornerStyle: 'round',
      sidePadding: 8,
    },
  },
  {
    key: 'immersive',
    labelAr: 'شاشة كاملة',
    labelEn: 'Edge-to-Edge',
    descAr: 'ملء الشاشة وإخفاء الشريط',
    descEn: 'Full width + auto-hide dock',
    patch: {
      phoneWidthPreset: 'full',
      phoneFullWidth: true,
      desktopWidthPreset: 'full',
      sidePadding: 0,
      autoHideDock: true,
      desktopBezelFrame: false,
    },
  },
];

export const DESKTOP_WIDTH_MAP: Record<DesktopWidthPreset, string> = {
  compact: '1024px',
  default: '1152px',
  wide: '1380px',
  full: '100%',
};

function clamp(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function sanitizeScreenPrefs(
  raw: Partial<ScreenDimensionsConfig> | null | undefined
): ScreenDimensionsConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SCREEN_PREFS };
  const validPhonePresets: ScreenWidthPreset[] = [
    'auto',
    '360',
    '390',
    '430',
    '480',
    'full',
    'custom',
  ];
  const validDesktopPresets: DesktopWidthPreset[] = ['default', 'compact', 'wide', 'full'];
  const validDensities: UiDensity[] = ['compact', 'balanced', 'spacious'];
  const validCorners: CornerStyle[] = ['crisp', 'smooth', 'round'];
  const validFonts: FontPreset[] = ['editorial', 'alexandria', 'changa', 'cairo', 'tajawal'];

  const phoneWidthPreset = validPhonePresets.includes(raw.phoneWidthPreset as ScreenWidthPreset)
    ? (raw.phoneWidthPreset as ScreenWidthPreset)
    : DEFAULT_SCREEN_PREFS.phoneWidthPreset;

  const desktopWidthPreset = validDesktopPresets.includes(
    raw.desktopWidthPreset as DesktopWidthPreset
  )
    ? (raw.desktopWidthPreset as DesktopWidthPreset)
    : DEFAULT_SCREEN_PREFS.desktopWidthPreset;

  const density = validDensities.includes(raw.density as UiDensity)
    ? (raw.density as UiDensity)
    : DEFAULT_SCREEN_PREFS.density;

  const cornerStyle = validCorners.includes(raw.cornerStyle as CornerStyle)
    ? (raw.cornerStyle as CornerStyle)
    : DEFAULT_SCREEN_PREFS.cornerStyle;

  const fontPreset = validFonts.includes(raw.fontPreset as FontPreset)
    ? (raw.fontPreset as FontPreset)
    : DEFAULT_SCREEN_PREFS.fontPreset;

  return {
    phoneWidthPreset,
    phoneCustomWidth: clamp(Number(raw.phoneCustomWidth), 320, 560, 430),
    phoneFullWidth:
      typeof raw.phoneFullWidth === 'boolean'
        ? raw.phoneFullWidth
        : phoneWidthPreset === 'full',
    uiScale: clamp(Number(raw.uiScale), 85, 120, 100),
    sidePadding: clamp(Number(raw.sidePadding), 0, 24, 0),
    safeTopOffset: clamp(Number(raw.safeTopOffset), 0, 40, 0),
    safeBottomOffset: clamp(Number(raw.safeBottomOffset), 0, 36, 0),
    desktopBezelFrame:
      typeof raw.desktopBezelFrame === 'boolean'
        ? raw.desktopBezelFrame
        : DEFAULT_SCREEN_PREFS.desktopBezelFrame,
    desktopWidthPreset,
    density,
    cornerStyle,
    autoHideDock: Boolean(raw.autoHideDock),
    batterySaver: Boolean(raw.batterySaver),
    eyeComfort: Boolean(raw.eyeComfort),
    screenDimmer: clamp(Number(raw.screenDimmer), 60, 100, 100),
    fontPreset,
  };
}

export function loadScreenPrefs(): ScreenDimensionsConfig {
  const saved = safeStorageGetJson<Partial<ScreenDimensionsConfig> | null>(
    SCREEN_PREFS_STORAGE_KEY,
    null
  );
  return sanitizeScreenPrefs(saved);
}

export function saveScreenPrefs(prefs: ScreenDimensionsConfig): void {
  safeStorageSetJson(SCREEN_PREFS_STORAGE_KEY, prefs);
}

export function resolveEffectivePhoneMaxWidth(prefs: ScreenDimensionsConfig): string {
  if (prefs.phoneFullWidth || prefs.phoneWidthPreset === 'full') return '100%';
  if (prefs.phoneWidthPreset === 'auto') return '430px';
  return `${prefs.phoneCustomWidth}px`;
}

/** Smartly picks optimal width, scale, and margins for the user's real viewport */
export function buildRecommendedPrefsForDevice(
  viewportWidth: number,
  viewportHeight: number
): Partial<ScreenDimensionsConfig> {
  if (viewportWidth <= 375) {
    return {
      phoneWidthPreset: '360',
      phoneFullWidth: true,
      phoneCustomWidth: 360,
      uiScale: 95,
      sidePadding: 0,
      density: 'compact',
      autoHideDock: viewportHeight <= 720,
    };
  }
  if (viewportWidth <= 414) {
    return {
      phoneWidthPreset: '390',
      phoneFullWidth: true,
      phoneCustomWidth: 390,
      uiScale: 100,
      sidePadding: 0,
      density: 'balanced',
      autoHideDock: false,
    };
  }
  if (viewportWidth <= 500) {
    return {
      phoneWidthPreset: '430',
      phoneFullWidth: true,
      phoneCustomWidth: 430,
      uiScale: 100,
      sidePadding: 4,
      density: 'balanced',
      autoHideDock: false,
    };
  }
  if (viewportWidth <= 1024) {
    return {
      phoneWidthPreset: '480',
      phoneFullWidth: false,
      phoneCustomWidth: 480,
      uiScale: 100,
      sidePadding: 8,
      density: 'spacious',
      desktopWidthPreset: 'compact',
    };
  }
  return {
    phoneWidthPreset: 'auto',
    phoneFullWidth: false,
    phoneCustomWidth: 430,
    uiScale: 100,
    sidePadding: 0,
    density: 'balanced',
    desktopWidthPreset: viewportWidth >= 1440 ? 'wide' : 'default',
    desktopBezelFrame: true,
  };
}

export function applyScreenPrefsToDocument(
  prefs: ScreenDimensionsConfig,
  phoneMode: boolean
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const maxWidth = resolveEffectivePhoneMaxWidth(prefs);
  const scaleRatio = (prefs.uiScale / 100).toFixed(3);
  const isFullPhone = prefs.phoneFullWidth || prefs.phoneWidthPreset === 'full';
  const dimOpacity = Math.max(0, Math.min(0.45, (100 - prefs.screenDimmer) / 100)).toFixed(3);

  root.style.setProperty('--app-ui-scale', scaleRatio);
  root.style.setProperty('--phone-max-width', maxWidth);
  root.style.setProperty(
    '--phone-dock-max-width',
    isFullPhone
      ? 'calc(100% - 20px)'
      : `min(calc(100% - 20px), calc(${maxWidth} - 20px))`
  );
  root.style.setProperty('--app-side-pad', `${prefs.sidePadding}px`);
  root.style.setProperty('--safe-top-offset', `${prefs.safeTopOffset}px`);
  root.style.setProperty('--safe-bottom-offset', `${prefs.safeBottomOffset}px`);
  root.style.setProperty('--desktop-max-width', DESKTOP_WIDTH_MAP[prefs.desktopWidthPreset]);
  root.style.setProperty('--screen-dim-opacity', dimOpacity);

  root.dataset.phoneFullWidth = isFullPhone ? 'true' : 'false';
  root.dataset.phoneBezel = prefs.desktopBezelFrame ? 'true' : 'false';
  root.dataset.customScale = prefs.uiScale !== 100 ? 'true' : 'false';
  root.dataset.hasCustomTop = prefs.safeTopOffset > 0 ? 'true' : 'false';
  root.dataset.hasCustomBottom = prefs.safeBottomOffset > 0 ? 'true' : 'false';
  root.dataset.uiDensity = prefs.density;
  root.dataset.cornerStyle = prefs.cornerStyle;
  root.dataset.batterySaver = prefs.batterySaver ? 'true' : 'false';
  root.dataset.eyeComfort = prefs.eyeComfort ? 'true' : 'false';
  root.dataset.fontPreset = prefs.fontPreset;

  if (phoneMode || prefs.uiScale !== 100) {
    root.style.fontSize = `${prefs.uiScale}%`;
  } else {
    root.style.fontSize = '';
  }
}

export function getScreenPrefsSummary(
  prefs: ScreenDimensionsConfig,
  language: 'ar' | 'en'
): string {
  const isFull = prefs.phoneFullWidth || prefs.phoneWidthPreset === 'full';
  const widthText = isFull
    ? language === 'ar'
      ? 'كامل'
      : 'Full'
    : prefs.phoneWidthPreset === 'auto'
    ? language === 'ar'
      ? 'تلقائي'
      : 'Auto'
    : `${prefs.phoneCustomWidth}px`;
  return `${widthText} · ${prefs.uiScale}%`;
}
