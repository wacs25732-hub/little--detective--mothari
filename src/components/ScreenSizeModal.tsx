import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Smartphone,
  Monitor,
  RotateCcw,
  Maximize2,
  Type,
  MoveHorizontal,
  ArrowDownToLine,
  ArrowUpFromLine,
  Frame,
  Check,
  Sparkles,
  Wand2,
  Moon,
  Sun,
  Zap,
  PanelBottomClose,
  LayoutGrid,
  Square,
} from 'lucide-react';
import { Language } from '../lib/i18n';
import {
  CornerStyle,
  DEFAULT_SCREEN_PREFS,
  DesktopWidthPreset,
  FONT_PRESETS,
  PHONE_WIDTH_PRESETS,
  SMART_DISPLAY_PROFILES,
  ScreenDimensionsConfig,
  SmartDisplayProfileKey,
  UiDensity,
  buildRecommendedPrefsForDevice,
  resolveEffectivePhoneMaxWidth,
} from '../lib/screenPrefs';

interface ScreenSizeModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  phoneMode: boolean;
  onSwitchMode: (mode: 'phone' | 'desktop') => void;
  prefs: ScreenDimensionsConfig;
  onUpdate: (partial: Partial<ScreenDimensionsConfig>) => void;
  onReset: () => void;
}

export default function ScreenSizeModal({
  open,
  onClose,
  language,
  phoneMode,
  onSwitchMode,
  prefs,
  onUpdate,
  onReset,
}: ScreenSizeModalProps) {
  const [viewport, setViewport] = useState(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 390, h: 844 }
  );
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!statusNote) return;
    const timer = window.setTimeout(() => setStatusNote(null), 2400);
    return () => window.clearTimeout(timer);
  }, [statusNote]);

  if (!open || typeof document === 'undefined') return null;

  const isAr = language === 'ar';
  const effectiveWidth = resolveEffectivePhoneMaxWidth(prefs);
  const isFullPhone = prefs.phoneFullWidth || prefs.phoneWidthPreset === 'full';
  const isDefault = JSON.stringify(prefs) === JSON.stringify(DEFAULT_SCREEN_PREFS);

  const previewFillPct = isFullPhone
    ? 100
    : Math.min(100, Math.max(58, Math.round((prefs.phoneCustomWidth / 520) * 100)));

  const desktopPresets: Array<{ key: DesktopWidthPreset; label: string; hint: string }> = [
    { key: 'compact', label: isAr ? 'مضغوط' : 'Compact', hint: '1024px' },
    { key: 'default', label: isAr ? 'قياسي' : 'Standard', hint: '1152px' },
    { key: 'wide', label: isAr ? 'واسع' : 'Wide', hint: '1380px' },
    { key: 'full', label: isAr ? 'كامل' : 'Full', hint: '100%' },
  ];

  const paddingSteps = [
    { val: 0, label: isAr ? 'بدون' : 'None' },
    { val: 8, label: isAr ? 'خفيف' : 'Sm' },
    { val: 14, label: isAr ? 'قياسي' : 'Md' },
    { val: 20, label: isAr ? 'مريح' : 'Lg' },
  ];

  const densityOptions: Array<{ key: UiDensity; label: string }> = [
    { key: 'compact', label: isAr ? 'مكثف' : 'Compact' },
    { key: 'balanced', label: isAr ? 'متوازن' : 'Balanced' },
    { key: 'spacious', label: isAr ? 'مريح' : 'Spacious' },
  ];

  const cornerOptions: Array<{ key: CornerStyle; label: string; radiusClass: string }> = [
    { key: 'crisp', label: isAr ? 'حاد' : 'Crisp', radiusClass: 'rounded-sm' },
    { key: 'smooth', label: isAr ? 'ناعم' : 'Smooth', radiusClass: 'rounded-lg' },
    { key: 'round', label: isAr ? 'دائري' : 'Round', radiusClass: 'rounded-full' },
  ];

  const profileIcon = (key: SmartDisplayProfileKey) => {
    if (key === 'night') return Moon;
    if (key === 'dense') return LayoutGrid;
    if (key === 'comfort') return Type;
    return Maximize2;
  };

  const handleAutoFitDevice = () => {
    const rec = buildRecommendedPrefsForDevice(viewport.w, viewport.h);
    onUpdate(rec);
    setStatusNote(
      isAr
        ? `تم ضبط المقاس المثالي لشاشة ${viewport.w} × ${viewport.h}`
        : `Fitted automatically for ${viewport.w} × ${viewport.h}`
    );
  };

  const modalContent = (
    <div
      className={`fixed inset-0 z-[210] flex justify-center bg-black/78 backdrop-blur-md modal-fade ${
        phoneMode ? 'items-end p-0' : 'items-end sm:items-center p-0 sm:p-4'
      }`}
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className={`w-full ${
          phoneMode ? 'max-w-full rounded-t-3xl border-t' : 'max-w-xl rounded-t-3xl sm:rounded-3xl border'
        } glass-surface border-white/15 shadow-2xl max-h-[89vh] flex flex-col overflow-hidden ${
          phoneMode ? 'mobile-sheet-up' : 'modal-pop'
        }`}
        style={phoneMode ? { maxWidth: 'min(100%, var(--phone-max-width, 430px))' } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {phoneMode && (
          <div className="pt-2.5 pb-1 flex justify-center shrink-0" aria-hidden="true">
            <div className="w-10 h-1 rounded-full bg-white/25" />
          </div>
        )}

        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/35 text-red-400 flex items-center justify-center shrink-0">
              <Maximize2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                {isAr ? 'تخصيص الشاشة والعرض' : 'Screen & Display Settings'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate font-mono tabular-nums">
                {isAr ? 'شاشتك الحالية:' : 'Your viewport:'} {viewport.w} × {viewport.h} px
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isDefault}
              onClick={() => {
                onReset();
                setStatusNote(isAr ? 'تمت إعادة الإعدادات الافتراضية' : 'Defaults restored');
              }}
              title={isAr ? 'إعادة للوضع الافتراضي' : 'Reset defaults'}
              className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 inline-flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer active:scale-90 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 inline-flex items-center justify-center text-slate-300 hover:text-white cursor-pointer active:scale-90 transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain">
          {/* Smart Status Feedback Banner */}
          {statusNote && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-semibold flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{statusNote}</span>
            </div>
          )}

          {/* Quick Mode Switch + Live Mini Frame Preview + Auto-Fit */}
          <div className="p-3.5 rounded-2xl bg-[#07090E]/90 border border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10 flex-1">
                <button
                  type="button"
                  onClick={() => onSwitchMode('phone')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    phoneMode ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{isAr ? 'وضع الهاتف' : 'Phone'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchMode('desktop')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    !phoneMode ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>{isAr ? 'وضع الحاسوب' : 'Desktop'}</span>
                </button>
              </div>
              <span className="px-2.5 py-1.5 rounded-xl bg-red-500/12 border border-red-500/25 text-red-300 text-[11px] font-mono font-bold tabular-nums shrink-0">
                {phoneMode ? (isFullPhone ? '100%' : effectiveWidth) : `${prefs.uiScale}%`}
              </span>
            </div>

            {phoneMode && (
              <div className="flex items-center justify-center py-1.5">
                <div
                  className={`relative h-16 border border-red-400/45 bg-gradient-to-b from-slate-800/70 to-[#0C111E] flex flex-col justify-between overflow-hidden transition-all duration-200 shadow-lg ${
                    prefs.cornerStyle === 'crisp'
                      ? 'rounded-sm'
                      : prefs.cornerStyle === 'round'
                      ? 'rounded-2xl'
                      : 'rounded-xl'
                  }`}
                  style={{ width: `${previewFillPct}%` }}
                >
                  <div
                    className="w-full bg-white/10 border-b border-white/10 flex items-center justify-center"
                    style={{ height: `${Math.max(10, 10 + Math.round(prefs.safeTopOffset * 0.35))}px` }}
                  >
                    <span className="w-6 h-1 rounded-full bg-white/30" />
                  </div>
                  <div
                    className="flex-1 flex items-center justify-center gap-1.5"
                    style={{ paddingInline: `${Math.max(6, Math.round(prefs.sidePadding * 0.8))}px` }}
                  >
                    <span className="h-4 flex-1 rounded bg-red-500/35 border border-red-400/30" />
                    <span className="h-4 flex-1 rounded bg-white/10" />
                  </div>
                  <div
                    className="w-full flex items-center justify-center"
                    style={{
                      paddingBottom: `${Math.max(3, 3 + Math.round(prefs.safeBottomOffset * 0.25))}px`,
                    }}
                  >
                    <span
                      className={`w-10 h-1 rounded-full transition-opacity ${
                        prefs.autoHideDock ? 'bg-emerald-400/60' : 'bg-white/30'
                      }`}
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleAutoFitDevice}
              className="w-full min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-red-600/20 via-amber-500/15 to-red-600/15 hover:from-red-600/30 hover:via-amber-500/25 border border-amber-400/35 text-amber-100 text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Wand2 className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {isAr
                  ? 'ضبط تلقائي ذكي ليناسب جهازي الآن'
                  : 'Smart Auto-Fit for My Device'}
              </span>
            </button>
          </div>

          {/* One-Tap Smart Profiles */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{isAr ? 'ملفات عرض جاهزة بضغطة واحدة' : 'Quick Display Profiles'}</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SMART_DISPLAY_PROFILES.map((profile) => {
                const Icon = profileIcon(profile.key);
                return (
                  <button
                    key={profile.key}
                    type="button"
                    onClick={() => {
                      onUpdate(profile.patch);
                      setStatusNote(
                        isAr
                          ? `تم تفعيل وضع «${profile.labelAr}»`
                          : `Applied "${profile.labelEn}" profile`
                      );
                    }}
                    className="p-2.5 rounded-xl bg-white/[0.035] hover:bg-white/[0.08] border border-white/10 hover:border-red-400/40 flex items-start gap-2.5 text-start transition-all cursor-pointer active:scale-95"
                  >
                    <span className="w-7 h-7 rounded-lg bg-red-600/15 border border-red-500/30 text-red-300 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {isAr ? profile.labelAr : profile.labelEn}
                      </div>
                      <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                        {isAr ? profile.descAr : profile.descEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phone Presets & Width Slider */}
          {phoneMode ? (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-red-400" />
                    <span>{isAr ? 'مقاسات جاهزة للهواتف' : 'Phone Size Presets'}</span>
                  </label>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {isFullPhone ? '100%' : `${prefs.phoneCustomWidth}px`}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {PHONE_WIDTH_PRESETS.map((preset) => {
                    const active = prefs.phoneWidthPreset === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => {
                          if (preset.key === 'full') {
                            onUpdate({
                              phoneWidthPreset: 'full',
                              phoneFullWidth: true,
                            });
                          } else if (preset.key === 'auto') {
                            onUpdate({
                              phoneWidthPreset: 'auto',
                              phoneFullWidth: false,
                              phoneCustomWidth: 430,
                            });
                          } else {
                            onUpdate({
                              phoneWidthPreset: preset.key,
                              phoneFullWidth: false,
                              phoneCustomWidth: Number(preset.width),
                            });
                          }
                        }}
                        className={`relative p-2.5 rounded-xl border text-center transition-all cursor-pointer active:scale-95 ${
                          active
                            ? 'bg-red-600/20 border-red-500/60 text-white shadow-[0_0_16px_-6px_rgba(220,38,38,0.6)]'
                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">
                          {isAr ? preset.labelAr : preset.labelEn}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {isAr ? preset.hintAr : preset.hintEn}
                        </div>
                        {active && (
                          <span className="absolute top-1.5 end-1.5 w-3.5 h-3.5 rounded-full bg-red-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Width Slider */}
              <div className="p-3.5 rounded-2xl bg-[#07090E]/75 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="phone-width-slider"
                    className="text-xs font-bold text-white flex items-center gap-1.5"
                  >
                    <MoveHorizontal className="w-3.5 h-3.5 text-red-400" />
                    <span>{isAr ? 'عرض الشاشة المخصص' : 'Custom Screen Width'}</span>
                  </label>
                  <span className="text-xs font-mono font-bold text-red-300 tabular-nums">
                    {isFullPhone ? (isAr ? 'كامل 100%' : 'Full 100%') : `${prefs.phoneCustomWidth} px`}
                  </span>
                </div>
                <input
                  id="phone-width-slider"
                  type="range"
                  min={320}
                  max={560}
                  step={5}
                  value={prefs.phoneCustomWidth}
                  onChange={(e) =>
                    onUpdate({
                      phoneWidthPreset: 'custom',
                      phoneFullWidth: false,
                      phoneCustomWidth: Number(e.target.value),
                    })
                  }
                  className="w-full h-2 rounded-lg appearance-none bg-white/10 accent-red-600 cursor-pointer"
                />
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                  <span>320px</span>
                  <span>390px</span>
                  <span>430px</span>
                  <span>560px</span>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-white flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 text-red-400" />
                <span>{isAr ? 'عرض المحتوى على الحاسوب' : 'Desktop Content Width'}</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {desktopPresets.map((opt) => {
                  const active = prefs.desktopWidthPreset === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onUpdate({ desktopWidthPreset: opt.key })}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer active:scale-95 ${
                        active
                          ? 'bg-red-600/20 border-red-500/60 text-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* UI / Text Scale Slider */}
          <div className="p-3.5 rounded-2xl bg-[#07090E]/75 border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ui-scale-slider"
                className="text-xs font-bold text-white flex items-center gap-1.5"
              >
                <Type className="w-3.5 h-3.5 text-amber-400" />
                <span>{isAr ? 'مقياس الواجهة والخطوط' : 'UI & Text Scale'}</span>
              </label>
              <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                {prefs.uiScale}%
              </span>
            </div>
            <input
              id="ui-scale-slider"
              type="range"
              min={85}
              max={120}
              step={5}
              value={prefs.uiScale}
              onChange={(e) => onUpdate({ uiScale: Number(e.target.value) })}
              className="w-full h-2 rounded-lg appearance-none bg-white/10 accent-amber-500 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>85%</span>
              <span>100%</span>
              <span>110%</span>
              <span>120%</span>
            </div>
          </div>

          {/* Font Family Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-white flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-red-400" />
              <span>{isAr ? 'نوع الخط' : 'Font Family'}</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FONT_PRESETS.map((fp) => {
                const active = prefs.fontPreset === fp.key;
                return (
                  <button
                    key={fp.key}
                    type="button"
                    onClick={() => onUpdate({ fontPreset: fp.key })}
                    style={{ fontFamily: fp.fontFamily }}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer active:scale-95 ${
                      active
                        ? 'bg-red-600/20 border-red-500/60 text-white shadow-[0_0_16px_-6px_rgba(220,38,38,0.55)]'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="text-sm font-bold leading-snug">{fp.sampleAr}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {isAr ? fp.labelAr : fp.labelEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visual Density & Corner Style */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
                <span>{isAr ? 'كثافة العرض' : 'Display Density'}</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {densityOptions.map((opt) => {
                  const active = prefs.density === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onUpdate({ density: opt.key })}
                      className={`min-h-[38px] rounded-xl border text-[11px] font-bold transition-all cursor-pointer active:scale-95 ${
                        active
                          ? 'bg-sky-500/20 border-sky-400/60 text-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Square className="w-3.5 h-3.5 text-violet-400" />
                <span>{isAr ? 'شكل حواف البطاقات' : 'Corner Radius'}</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {cornerOptions.map((opt) => {
                  const active = prefs.cornerStyle === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onUpdate({ cornerStyle: opt.key })}
                      className={`min-h-[38px] rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                        active
                          ? 'bg-violet-500/20 border-violet-400/60 text-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 border border-current ${opt.radiusClass}`} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Side Padding */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">
                {isAr ? 'هوامش الجوانب (للشاشات المنحنية)' : 'Side Margins (Curved Screens)'}
              </span>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {prefs.sidePadding}px
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {paddingSteps.map((st) => {
                const active = prefs.sidePadding === st.val;
                return (
                  <button
                    key={st.val}
                    type="button"
                    onClick={() => onUpdate({ sidePadding: st.val })}
                    className={`min-h-[38px] rounded-xl border text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                      active
                        ? 'bg-red-600/20 border-red-500/55 text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Safe Area Notch & Home Indicator Offsets (Phone Mode) */}
          {phoneMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-[#07090E]/75 border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="safe-top-slider"
                    className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>{isAr ? 'هامش النوتش العلوي' : 'Top Notch Offset'}</span>
                  </label>
                  <span className="text-[11px] font-mono text-sky-300 tabular-nums">
                    {prefs.safeTopOffset}px
                  </span>
                </div>
                <input
                  id="safe-top-slider"
                  type="range"
                  min={0}
                  max={40}
                  step={2}
                  value={prefs.safeTopOffset}
                  onChange={(e) => onUpdate({ safeTopOffset: Number(e.target.value) })}
                  className="w-full h-1.5 rounded-lg appearance-none bg-white/10 accent-sky-500 cursor-pointer"
                />
              </div>

              <div className="p-3 rounded-2xl bg-[#07090E]/75 border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="safe-bottom-slider"
                    className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5"
                  >
                    <ArrowUpFromLine className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{isAr ? 'رفع الشريط السفلي' : 'Bottom Bar Lift'}</span>
                  </label>
                  <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                    {prefs.safeBottomOffset}px
                  </span>
                </div>
                <input
                  id="safe-bottom-slider"
                  type="range"
                  min={0}
                  max={36}
                  step={2}
                  value={prefs.safeBottomOffset}
                  onChange={(e) => onUpdate({ safeBottomOffset: Number(e.target.value) })}
                  className="w-full h-1.5 rounded-lg appearance-none bg-white/10 accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Night Viewing Dimmer */}
          <div className="p-3.5 rounded-2xl bg-[#07090E]/75 border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="screen-dimmer-slider"
                className="text-xs font-bold text-white flex items-center gap-1.5"
              >
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                <span>{isAr ? 'سطوع الشاشة (تعتيم ليلي)' : 'Screen Brightness Dimmer'}</span>
              </label>
              <span className="text-xs font-mono font-bold text-amber-200 tabular-nums">
                {prefs.screenDimmer}%
              </span>
            </div>
            <input
              id="screen-dimmer-slider"
              type="range"
              min={60}
              max={100}
              step={2}
              value={prefs.screenDimmer}
              onChange={(e) => onUpdate({ screenDimmer: Number(e.target.value) })}
              className="w-full h-2 rounded-lg appearance-none bg-white/10 accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Feature Toggles */}
          <div className="space-y-2">
            {phoneMode && (
              <button
                type="button"
                onClick={() => onUpdate({ autoHideDock: !prefs.autoHideDock })}
                className="w-full p-3 rounded-2xl bg-[#07090E]/75 border border-white/10 flex items-center justify-between gap-3 cursor-pointer hover:border-white/20 transition-colors"
              >
                <div className="flex items-center gap-2.5 text-start min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                    <PanelBottomClose className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {isAr ? 'إخفاء الشريط السفلي عند التمرير' : 'Auto-Hide Bottom Dock'}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {isAr ? 'مساحة أكبر عند النزول ويعود تلقائياً' : 'Hides on scroll down, returns on scroll up'}
                    </div>
                  </div>
                </div>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    prefs.autoHideDock ? 'bg-emerald-600 justify-end' : 'bg-white/15 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow" />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onUpdate({ eyeComfort: !prefs.eyeComfort })}
              className="w-full p-3 rounded-2xl bg-[#07090E]/75 border border-white/10 flex items-center justify-between gap-3 cursor-pointer hover:border-white/20 transition-colors"
            >
              <div className="flex items-center gap-2.5 text-start min-w-0">
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                  <Moon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {isAr ? 'فلتر راحة العين الدافئ' : 'Warm Eye-Comfort Filter'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {isAr ? 'يخفف الإضاءة الزرقاء للمشاهدة الليلية' : 'Reduces blue light for late-night viewing'}
                  </div>
                </div>
              </div>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  prefs.eyeComfort ? 'bg-amber-600 justify-end' : 'bg-white/15 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ batterySaver: !prefs.batterySaver })}
              className="w-full p-3 rounded-2xl bg-[#07090E]/75 border border-white/10 flex items-center justify-between gap-3 cursor-pointer hover:border-white/20 transition-colors"
            >
              <div className="flex items-center gap-2.5 text-start min-w-0">
                <span className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {isAr ? 'وضع توفير البطارية والأداء السريع' : 'Battery Saver & Fast Mode'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {isAr ? 'يوقف الحركات الثقيلة وتأثير الضبابية' : 'Disables heavy animations & blur effects'}
                  </div>
                </div>
              </div>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  prefs.batterySaver ? 'bg-sky-600 justify-end' : 'bg-white/15 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </span>
            </button>

            {phoneMode && (
              <button
                type="button"
                onClick={() => onUpdate({ desktopBezelFrame: !prefs.desktopBezelFrame })}
                className="w-full p-3 rounded-2xl bg-[#07090E]/75 border border-white/10 flex items-center justify-between gap-3 cursor-pointer hover:border-white/20 transition-colors"
              >
                <div className="flex items-center gap-2.5 text-start min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/10 text-slate-200 flex items-center justify-center shrink-0">
                    <Frame className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {isAr ? 'إطار الهاتف على الشاشات الكبيرة' : 'Phone Frame on Large Screens'}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {isAr ? 'إظهار حدود وظل أنيق حول وضع الهاتف' : 'Show subtle bezel & shadow border'}
                    </div>
                  </div>
                </div>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    prefs.desktopBezelFrame ? 'bg-red-600 justify-end' : 'bg-white/15 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow" />
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-4 sm:px-5 py-3 border-t border-white/10 flex items-center gap-2.5 shrink-0 bg-[#0A0E17]/80"
          style={
            phoneMode
              ? { paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }
              : undefined
          }
        >
          <button
            type="button"
            disabled={isDefault}
            onClick={() => {
              onReset();
              setStatusNote(isAr ? 'تمت إعادة الإعدادات الافتراضية' : 'Defaults restored');
            }}
            className="glass-btn min-h-[42px] px-3.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {isAr ? 'افتراضي' : 'Reset'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="glass-btn-active flex-1 min-h-[42px] px-4 rounded-xl text-xs font-bold text-white cursor-pointer"
          >
            {isAr ? 'تم — حفظ الإعدادات' : 'Done — Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
