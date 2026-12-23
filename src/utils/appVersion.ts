export const APP_VERSION = '1.0.10';
export const AUTHORIZED_EXCEL_EMAIL = 'ahmer.iqbal.khan@gmail.com';

export function isAuthorizedExcelUser(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === AUTHORIZED_EXCEL_EMAIL.toLowerCase();
}

export function getUnauthorizedExcelMessage(language: 'en' | 'ur'): string {
  return language === 'ur'
    ? 'ایکسل ڈاؤن لوڈ صرف مجاز آئی ڈی سے ہو سکتا ہے'
    : 'Excel download sirf authorized id se ho sakta hai';
}
