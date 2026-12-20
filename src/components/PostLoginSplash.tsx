import React, { useEffect, useState } from 'react';
import type { CompanySettings } from '../types/abms';

const APP_FALLBACK_LOGO = '/assets/aistudio/ic_aqsa_launcher_98dccb69.png';
const SPLASH_DURATION_MS = 3000;

interface PostLoginSplashProps {
  companySettings: CompanySettings;
  onComplete: () => void;
}

export const PostLoginSplash: React.FC<PostLoginSplashProps> = ({
  companySettings,
  onComplete,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const [barStarted, setBarStarted] = useState(false);

  const hasCompanyLogo = Boolean(companySettings.logoUrl && companySettings.logoUrl.trim()) && !logoFailed;
  const displaySrc = hasCompanyLogo ? companySettings.logoUrl! : APP_FALLBACK_LOGO;

  useEffect(() => {
    setLogoFailed(false);
  }, [companySettings.logoUrl]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setBarStarted(true);
    });
    const timerId = window.setTimeout(() => {
      onComplete();
    }, SPLASH_DURATION_MS);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${companySettings.companyName}`}
      className="keep-dark-surface fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0A1628] px-6 text-center select-none"
    >
      <div
        className={
          hasCompanyLogo
            ? 'flex h-40 w-40 sm:h-48 sm:w-48 items-center justify-center rounded-2xl bg-white p-3 border-2 border-[#D4AF37]/70 shadow-2xl overflow-hidden'
            : 'flex h-44 w-44 sm:h-52 sm:w-52 items-center justify-center rounded-2xl bg-[#0A1628] border border-[#D4AF37]/40 shadow-2xl overflow-hidden'
        }
      >
        <img
          src={displaySrc}
          alt={hasCompanyLogo ? companySettings.companyName : 'Aqsa Inventory System'}
          onError={() => {
            if (hasCompanyLogo) setLogoFailed(true);
          }}
          className={
            hasCompanyLogo
              ? 'max-h-full max-w-full object-contain'
              : 'h-full w-full object-cover'
          }
        />
      </div>

      <h1 className="mt-6 max-w-md text-2xl sm:text-3xl font-bold tracking-tight text-white">
        {companySettings.companyName}
      </h1>

      <div className="mt-8 h-1 w-48 overflow-hidden rounded-full bg-[#13233F]">
        <div
          className={`h-full w-full origin-left rounded-full bg-[#D4AF37] transition-transform duration-[3000ms] ease-linear ${
            barStarted ? 'scale-x-100' : 'scale-x-0'
          }`}
        />
      </div>
    </div>
  );
};
