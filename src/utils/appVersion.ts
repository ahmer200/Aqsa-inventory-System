export const APP_VERSION = '1.0.28';
export const AUTHORIZED_EXCEL_EMAIL = 'ahmer.iqbal.khan@gmail.com';
export const UPDATE_JUST_INSTALLED_KEY = 'abms_update_just_installed_v1';
export const UPDATE_RELOAD_GUARD_KEY = 'abms_update_reload_guard_v1';

export function isAuthorizedExcelUser(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === AUTHORIZED_EXCEL_EMAIL.toLowerCase();
}

export function getUnauthorizedExcelMessage(language: 'en' | 'ur'): string {
  return language === 'ur'
    ? 'ایکسل ڈاؤن لوڈ صرف مجاز آئی ڈی سے ہو سکتا ہے'
    : 'Excel download sirf authorized id se ho sakta hai';
}

/** Fetches the latest deployed version with cache-busting, checking /version.json then /api/version. */
export async function fetchRemoteAppVersion(): Promise<string | null> {
  const endpoints = [`/version.json?t=${Date.now()}`, `/api/version?t=${Date.now()}`];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { version?: string };
      const remoteVersion = typeof data?.version === 'string' ? data.version.trim() : '';
      if (remoteVersion) return remoteVersion;
    } catch {
      // Try next endpoint or fail silently if offline
    }
  }
  return null;
}

/** Checks whether the remote version differs from the currently running bundle. */
export function isAppUpdateRequired(remoteVersion: string | null | undefined, currentVersion = APP_VERSION): boolean {
  const cleanRemote = (remoteVersion || '').trim();
  const cleanCurrent = (currentVersion || '').trim();
  return Boolean(cleanRemote && cleanCurrent && cleanRemote !== cleanCurrent);
}
