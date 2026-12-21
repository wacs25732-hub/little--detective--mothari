import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  reloading: boolean;
}

const AUTO_RELOAD_KEY = 'conan_stale_bundle_reload_at';
const AUTO_RELOAD_COOLDOWN_MS = 15000;

function isStaleBundleOrHookMismatch(message: string): boolean {
  if (!message) return false;
  return (
    /Cannot read properties of null \(reading 'use[A-Za-z]+'\)/i.test(message) ||
    /Invalid hook call/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /Loading chunk [\w-]+ failed/i.test(message)
  );
}

function shouldAttemptAutoReload(message: string): boolean {
  if (!isStaleBundleOrHookMismatch(message)) return false;
  try {
    const last = Number(sessionStorage.getItem(AUTO_RELOAD_KEY) || '0');
    if (Date.now() - last < AUTO_RELOAD_COOLDOWN_MS) return false;
    return true;
  } catch {
    return false;
  }
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', reloading: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const message = error?.message || 'Unexpected application error';
    return {
      hasError: true,
      message,
      reloading: shouldAttemptAutoReload(message),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, info);
    if (shouldAttemptAutoReload(error?.message || '')) {
      try {
        sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }
      window.location.reload();
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '', reloading: false });
  };

  render() {
    if (this.state.hasError) {
      let friendlyMsg = 'حدث خطأ غير متوقع أثناء تشغيل المنصة أو مزامنة التخزين.';
      if (this.state.reloading) {
        friendlyMsg = 'تم تحديث ملفات المنصة، جارٍ إعادة تحميل الصفحة تلقائياً...';
      } else {
        try {
          const parsed = JSON.parse(this.state.message);
          if (parsed && typeof parsed.error === 'string') {
            friendlyMsg = parsed.error;
          }
        } catch {
          if (this.state.message) friendlyMsg = this.state.message;
        }
      }

      return (
        <div
          className="min-h-screen bg-[#07090E] text-slate-100 flex items-center justify-center p-6"
          dir="rtl"
        >
          <div className="max-w-md w-full bg-[#0D111A] border border-red-500/40 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-red-600/20 border border-red-500/40 text-red-400 flex items-center justify-center mx-auto">
              {this.state.reloading ? (
                <RefreshCw className="w-6 h-6 animate-spin" />
              ) : (
                <AlertTriangle className="w-6 h-6" />
              )}
            </div>
            <h1 className="text-lg font-bold text-white">
              {this.state.reloading ? 'جارٍ مزامنة التحديث...' : 'تنبيه في النظام أو المزامنة'}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed break-words">{friendlyMsg}</p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>إعادة تحميل الصفحة</span>
              </button>
              {!this.state.reloading && (
                <button
                  type="button"
                  onClick={this.handleReset}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  <span>محاولة المتابعة</span>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
