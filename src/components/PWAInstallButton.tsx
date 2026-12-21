import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-3 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/25 transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${className}`}
      >
        <Download className="w-4 h-4" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-2 rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#D4AF37] transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${className}`}
        >
          <Download className="w-4 h-4 text-[#D4AF37]" />
          Install on iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 no-print">
            <div className="w-full max-w-sm rounded-xl border border-[#243B61] bg-[#13233F] p-6 text-slate-100">
              <h3 className="text-lg font-semibold text-[#D4AF37]">Install Aqsa Inventory System on iPhone / iPad</h3>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari toolbar.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#D4AF37] py-2.5 text-sm font-semibold text-[#0A1628]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 rounded-lg border border-amber-500/40 bg-amber-950/95 px-3 py-2 text-xs font-medium text-amber-200 shadow-lg no-print"
    >
      Offline Mode — Local data active, cloud sync resumes online.
    </div>
  );
};
