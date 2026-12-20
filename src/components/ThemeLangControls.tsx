import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { LanguageOption, ThemeMode } from '../types/abms';
import { getTranslations } from '../utils/i18n';

interface LanguageToggleProps {
  language: LanguageOption;
  onChange: (lang: LanguageOption) => void;
  className?: string;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({
  language,
  onChange,
  className = '',
}) => {
  return (
    <div
      role="group"
      aria-label="Language toggle"
      dir="ltr"
      className={`inline-flex items-center rounded-lg border border-[#243B61] bg-[#13233F] p-0.5 text-xs font-bold shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => onChange('en')}
        aria-pressed={language === 'en'}
        className={`rounded-md px-2 py-1 min-h-[28px] transition-colors whitespace-nowrap ${
          language === 'en'
            ? 'bg-[#D4AF37] text-[#0A1628]'
            : 'text-slate-300 hover:text-white'
        }`}
      >
        EN
      </button>
      <span className="px-0.5 text-slate-500 select-none">|</span>
      <button
        type="button"
        onClick={() => onChange('ur')}
        aria-pressed={language === 'ur'}
        className={`rounded-md px-2 py-1 min-h-[28px] transition-colors whitespace-nowrap ${
          language === 'ur'
            ? 'bg-[#D4AF37] text-[#0A1628]'
            : 'text-slate-300 hover:text-white'
        }`}
      >
        اردو
      </button>
    </div>
  );
};

interface ThemeToggleProps {
  theme: ThemeMode;
  language: LanguageOption;
  onToggle: () => void;
  showLabel?: boolean;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  theme,
  language,
  onToggle,
  showLabel = false,
  className = '',
}) => {
  const t = getTranslations(language);
  const isDark = theme === 'dark';
  const label = isDark ? t.lightMode : t.darkMode;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] transition-colors min-h-[34px] shrink-0 whitespace-nowrap ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#D4AF37]" />
      ) : (
        <Moon className="w-4 h-4 text-[#D4AF37]" />
      )}
      {showLabel && <span>{label}</span>}
    </button>
  );
};
