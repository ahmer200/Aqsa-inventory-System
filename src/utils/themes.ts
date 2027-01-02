import type { ThemeMode } from '../types/abms';

export type ThemeId =
  | 'light_safed'
  | 'light_neela'
  | 'light_hara'
  | 'light_sunehra'
  | 'light_gulabi'
  | 'dark_gehra_neela'
  | 'dark_kaala'
  | 'dark_gehra_hara'
  | 'dark_baingani'
  | 'dark_gehra_lal';

export interface AppThemePalette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  header: string;
  border: string;
  borderSoft: string;
  text: string;
  text2: string;
  text3: string;
  muted: string;
  accent: string;
  accentText: string;
  accentLabel: string;
  accentSoft: string;
  inputBg: string;
  inputText: string;
  hoverBg: string;
}

export interface AppThemeDefinition {
  id: ThemeId;
  mode: ThemeMode;
  name: string;
  nameUr: string;
  subtitle: string;
  palette: AppThemePalette;
}

export const DEFAULT_DARK_THEME_ID: ThemeId = 'dark_gehra_neela';
export const DEFAULT_LIGHT_THEME_ID: ThemeId = 'light_safed';

export const APP_THEMES: readonly AppThemeDefinition[] = [
  // 5 LIGHT THEMES
  {
    id: 'light_safed',
    mode: 'light',
    name: 'Safed',
    nameUr: 'سفید',
    subtitle: 'Classic White',
    palette: {
      bg: '#F1F5F9',
      surface: '#FFFFFF',
      surfaceAlt: '#F8FAFC',
      header: 'rgba(255, 255, 255, 0.96)',
      border: '#CBD5E1',
      borderSoft: '#E2E8F0',
      text: '#0F172A',
      text2: '#1E293B',
      text3: '#334155',
      muted: '#64748B',
      accent: '#D4AF37',
      accentText: '#0A1628',
      accentLabel: '#92660A',
      accentSoft: 'rgba(212, 175, 55, 0.16)',
      inputBg: '#FFFFFF',
      inputText: '#0F172A',
      hoverBg: '#E2E8F0',
    },
  },
  {
    id: 'light_neela',
    mode: 'light',
    name: 'Neela',
    nameUr: 'نیلا',
    subtitle: 'Sky Blue',
    palette: {
      bg: '#EFF6FF',
      surface: '#FFFFFF',
      surfaceAlt: '#F0F7FF',
      header: 'rgba(255, 255, 255, 0.96)',
      border: '#93C5FD',
      borderSoft: '#DBEAFE',
      text: '#0C2240',
      text2: '#1E3A5F',
      text3: '#2E4F7A',
      muted: '#4B6B94',
      accent: '#2563EB',
      accentText: '#FFFFFF',
      accentLabel: '#1D4ED8',
      accentSoft: 'rgba(37, 99, 235, 0.14)',
      inputBg: '#FFFFFF',
      inputText: '#0C2240',
      hoverBg: '#DBEAFE',
    },
  },
  {
    id: 'light_hara',
    mode: 'light',
    name: 'Hara',
    nameUr: 'ہرا',
    subtitle: 'Fresh Emerald',
    palette: {
      bg: '#ECFDF5',
      surface: '#FFFFFF',
      surfaceAlt: '#F2FBF7',
      header: 'rgba(255, 255, 255, 0.96)',
      border: '#6EE7B7',
      borderSoft: '#D1FAE5',
      text: '#062C22',
      text2: '#0B4635',
      text3: '#1B5E4B',
      muted: '#3B7564',
      accent: '#059669',
      accentText: '#FFFFFF',
      accentLabel: '#047857',
      accentSoft: 'rgba(5, 150, 105, 0.14)',
      inputBg: '#FFFFFF',
      inputText: '#062C22',
      hoverBg: '#D1FAE5',
    },
  },
  {
    id: 'light_sunehra',
    mode: 'light',
    name: 'Sunehra',
    nameUr: 'سنہرا',
    subtitle: 'Warm Gold',
    palette: {
      bg: '#FDF8EC',
      surface: '#FFFFFF',
      surfaceAlt: '#FAF3E1',
      header: 'rgba(255, 252, 245, 0.96)',
      border: '#E5CFA0',
      borderSoft: '#F1E3C3',
      text: '#2C1E05',
      text2: '#4A330A',
      text3: '#6B4C16',
      muted: '#826735',
      accent: '#B47B0A',
      accentText: '#FFFFFF',
      accentLabel: '#8C5E05',
      accentSoft: 'rgba(180, 123, 10, 0.14)',
      inputBg: '#FFFFFF',
      inputText: '#2C1E05',
      hoverBg: '#F1E3C3',
    },
  },
  {
    id: 'light_gulabi',
    mode: 'light',
    name: 'Gulabi',
    nameUr: 'گلابی',
    subtitle: 'Soft Rose',
    palette: {
      bg: '#FFF1F5',
      surface: '#FFFFFF',
      surfaceAlt: '#FFF6F8',
      header: 'rgba(255, 250, 252, 0.96)',
      border: '#F9A8D4',
      borderSoft: '#FCE7F3',
      text: '#3B0A22',
      text2: '#5B1436',
      text3: '#7A294E',
      muted: '#8D4968',
      accent: '#DB2777',
      accentText: '#FFFFFF',
      accentLabel: '#BE185D',
      accentSoft: 'rgba(219, 39, 119, 0.13)',
      inputBg: '#FFFFFF',
      inputText: '#3B0A22',
      hoverBg: '#FCE7F3',
    },
  },

  // 5 DARK THEMES
  {
    id: 'dark_gehra_neela',
    mode: 'dark',
    name: 'Gehra Neela',
    nameUr: 'گہرا نیلا',
    subtitle: 'Royal Navy',
    palette: {
      bg: '#0A1628',
      surface: '#13233F',
      surfaceAlt: '#0F1E36',
      header: 'rgba(10, 22, 40, 0.95)',
      border: '#243B61',
      borderSoft: 'rgba(36, 59, 97, 0.65)',
      text: '#F8FAFC',
      text2: '#E2E8F0',
      text3: '#CBD5E1',
      muted: '#94A3B8',
      accent: '#D4AF37',
      accentText: '#0A1628',
      accentLabel: '#D4AF37',
      accentSoft: 'rgba(212, 175, 55, 0.16)',
      inputBg: '#0A1628',
      inputText: '#F8FAFC',
      hoverBg: '#1C3156',
    },
  },
  {
    id: 'dark_kaala',
    mode: 'dark',
    name: 'Kaala',
    nameUr: 'کالا',
    subtitle: 'Midnight Black',
    palette: {
      bg: '#0B0D10',
      surface: '#161A20',
      surfaceAlt: '#111419',
      header: 'rgba(11, 13, 16, 0.95)',
      border: '#2E3540',
      borderSoft: 'rgba(46, 53, 64, 0.72)',
      text: '#F8FAFC',
      text2: '#E5E7EB',
      text3: '#D1D5DB',
      muted: '#9CA3AF',
      accent: '#E2B93B',
      accentText: '#0B0D10',
      accentLabel: '#F0CA52',
      accentSoft: 'rgba(226, 185, 59, 0.16)',
      inputBg: '#0E1115',
      inputText: '#F8FAFC',
      hoverBg: '#222832',
    },
  },
  {
    id: 'dark_gehra_hara',
    mode: 'dark',
    name: 'Gehra Hara',
    nameUr: 'گہرا ہرا',
    subtitle: 'Deep Emerald',
    palette: {
      bg: '#071A14',
      surface: '#0F2A21',
      surfaceAlt: '#0B221A',
      header: 'rgba(7, 26, 20, 0.95)',
      border: '#1F4D3D',
      borderSoft: 'rgba(31, 77, 61, 0.72)',
      text: '#F0FDF9',
      text2: '#D1FAE5',
      text3: '#A7F3D0',
      muted: '#86BFA8',
      accent: '#34D399',
      accentText: '#042318',
      accentLabel: '#34D399',
      accentSoft: 'rgba(52, 211, 153, 0.16)',
      inputBg: '#071A14',
      inputText: '#F0FDF9',
      hoverBg: '#173C2F',
    },
  },
  {
    id: 'dark_baingani',
    mode: 'dark',
    name: 'Baingani',
    nameUr: 'بینگنی',
    subtitle: 'Royal Purple',
    palette: {
      bg: '#130D24',
      surface: '#1F1638',
      surfaceAlt: '#18112C',
      header: 'rgba(19, 13, 36, 0.95)',
      border: '#3E2D6B',
      borderSoft: 'rgba(62, 45, 107, 0.72)',
      text: '#F5F3FF',
      text2: '#EDE9FE',
      text3: '#DDD6FE',
      muted: '#B4A7D6',
      accent: '#C084FC',
      accentText: '#1A0B2E',
      accentLabel: '#D8B4FE',
      accentSoft: 'rgba(192, 132, 252, 0.18)',
      inputBg: '#130D24',
      inputText: '#F5F3FF',
      hoverBg: '#2C2050',
    },
  },
  {
    id: 'dark_gehra_lal',
    mode: 'dark',
    name: 'Gehra Surkh',
    nameUr: 'گہرا سرخ',
    subtitle: 'Deep Burgundy',
    palette: {
      bg: '#1B0B10',
      surface: '#2C141D',
      surfaceAlt: '#220F16',
      header: 'rgba(27, 11, 16, 0.95)',
      border: '#5A2637',
      borderSoft: 'rgba(90, 38, 55, 0.72)',
      text: '#FFF5F7',
      text2: '#FCE7EC',
      text3: '#F5D0DC',
      muted: '#CFA2B2',
      accent: '#F59E0B',
      accentText: '#1B0B10',
      accentLabel: '#FBBF24',
      accentSoft: 'rgba(245, 158, 11, 0.18)',
      inputBg: '#1B0B10',
      inputText: '#FFF5F7',
      hoverBg: '#3E1C28',
    },
  },
];

export const LIGHT_THEMES = APP_THEMES.filter((t) => t.mode === 'light');
export const DARK_THEMES = APP_THEMES.filter((t) => t.mode === 'dark');

export function isValidThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && APP_THEMES.some((t) => t.id === value);
}

export function getThemeDefinition(themeId?: string | null, fallbackMode: ThemeMode = 'dark'): AppThemeDefinition {
  if (isValidThemeId(themeId)) {
    const found = APP_THEMES.find((t) => t.id === themeId);
    if (found) return found;
  }
  const fallbackId = fallbackMode === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
  return APP_THEMES.find((t) => t.id === fallbackId)!;
}

export function getThemeModeForId(themeId?: string | null, fallbackMode: ThemeMode = 'dark'): ThemeMode {
  return getThemeDefinition(themeId, fallbackMode).mode;
}

export function getWorkspaceThemeStorageKey(workspaceId: string): string {
  const clean = (workspaceId || 'default').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `abms_theme_id_v1_${clean}`;
}

export function getUserThemeModePrefKey(userId: string): string {
  const clean = (userId || 'anon').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `abms_theme_mode_pref_v1_${clean}`;
}

export function resolveSystemThemeMode(): ThemeMode {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

export function applyThemeToDocument(themeId?: string | null, fallbackMode: ThemeMode = 'dark'): AppThemeDefinition {
  const def = getThemeDefinition(themeId, fallbackMode);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.theme = def.mode;
    root.dataset.themeId = def.id;
    const p = def.palette;
    root.style.setProperty('--th-bg', p.bg);
    root.style.setProperty('--th-surface', p.surface);
    root.style.setProperty('--th-surface-alt', p.surfaceAlt);
    root.style.setProperty('--th-header', p.header);
    root.style.setProperty('--th-border', p.border);
    root.style.setProperty('--th-border-soft', p.borderSoft);
    root.style.setProperty('--th-text', p.text);
    root.style.setProperty('--th-text-2', p.text2);
    root.style.setProperty('--th-text-3', p.text3);
    root.style.setProperty('--th-muted', p.muted);
    root.style.setProperty('--th-accent', p.accent);
    root.style.setProperty('--th-accent-text', p.accentText);
    root.style.setProperty('--th-accent-label', p.accentLabel);
    root.style.setProperty('--th-accent-soft', p.accentSoft);
    root.style.setProperty('--th-input-bg', p.inputBg);
    root.style.setProperty('--th-input-text', p.inputText);
    root.style.setProperty('--th-hover-bg', p.hoverBg);
  }
  return def;
}
