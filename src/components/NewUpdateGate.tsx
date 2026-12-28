import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { LanguageOption } from '../types/abms';
import { APP_VERSION, UPDATE_RELOAD_GUARD_KEY } from '../utils/appVersion';

interface NewUpdateGateProps {
  remoteVersion: string;
  language: LanguageOption;
  updating: boolean;
  onUpdateNow: () => void;
}

export const NewUpdateGate: React.FC<NewUpdateGateProps> = ({
  remoteVersion,
  language,
  updating,
  onUpdateNow,
}) => {
  const isUr = language === 'ur';
  const [secondsLeft, setSecondsLeft] = useState(3);
  const [autoSkipped, setAutoSkipped] = useState(false);

  useEffect(() => {
    // Prevent an infinite auto-reload loop if CDN still serves the old bundle
    try {
      const raw = sessionStorage.getItem(UPDATE_RELOAD_GUARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { version?: string; ts?: number };
        if (parsed.version === remoteVersion && Date.now() - (parsed.ts || 0) < 15000) {
          setAutoSkipped(true);
          return;
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onUpdateNow();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [remoteVersion, onUpdateNow]);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="new-update-title"
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#0A1628] p-4 text-slate-100"
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-[#D4AF37] bg-[#13233F] p-6 sm:p-8 text-center shadow-2xl space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4AF37]/60 bg-[#0A1628] text-[#D4AF37]">
          <RefreshCw className={`h-8 w-8 ${updating ? 'animate-spin' : ''}`} />
        </div>

        <div className="space-y-1.5">
          <h1 id="new-update-title" className="text-2xl font-extrabold tracking-tight text-[#D4AF37]">
            {isUr ? 'نیا اپڈیٹ' : 'New Update'}
          </h1>
          <p className="font-mono-num text-xs font-semibold text-slate-300">
            v{APP_VERSION} → v{remoteVersion}
          </p>
        </div>

        <p className="text-sm leading-relaxed text-slate-200">
          {isUr
            ? 'ایپ کا نیا اپڈیٹ آ گیا ہے، اس لیے آپ کو خودکار لاگ آؤٹ کر دیا گیا ہے۔ پہلے ایپ اپڈیٹ ہوگی، پھر آپ دوبارہ لاگ ان کر سکیں گے۔'
            : 'A new update is available, so you have been logged out automatically. Please wait while the app updates before logging in again.'}
        </p>

        {updating ? (
          <p className="text-xs font-semibold text-[#D4AF37]">
            {isUr ? 'ایپ اپڈیٹ ہو رہی ہے...' : 'Updating app, please wait...'}
          </p>
        ) : autoSkipped ? (
          <p className="text-xs font-semibold text-amber-300">
            {isUr
              ? 'اپڈیٹ مکمل کرنے کے لیے نیچے بٹن دبائیں۔'
              : 'Tap the button below to complete the update and load the latest version.'}
          </p>
        ) : (
          <p className="text-xs font-semibold text-slate-300">
            {isUr
              ? `${secondsLeft} سیکنڈ میں خودکار اپڈیٹ ہو جائے گی...`
              : `Updating automatically in ${secondsLeft}s...`}
          </p>
        )}

        <button
          type="button"
          disabled={updating}
          onClick={onUpdateNow}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 min-h-[46px]"
        >
          <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
          {updating
            ? isUr
              ? 'اپڈیٹ ہو رہا ہے...'
              : 'Updating...'
            : isUr
            ? 'ابھی اپڈیٹ کریں'
            : 'Update Now'}
        </button>

        <p className="text-[11px] text-slate-400">
          {isUr
            ? 'آپ کا تمام محفوظ ڈیٹا بالکل محفوظ ہے، کچھ حذف نہیں ہوگا۔'
            : 'All your saved data is safe and will not be deleted.'}
        </p>
      </div>
    </div>
  );
};
