export function formatDateDDMMYYYY(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function parseDDMMYYYY(str: string): Date | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(str.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) {
    return null;
  }
  return d;
}

export function isDateInRange(dateStr: string, fromStr?: string, toStr?: string): boolean {
  const target = parseDDMMYYYY(dateStr);
  if (!target) return false;
  if (fromStr) {
    const from = parseDDMMYYYY(fromStr);
    if (from && target < from) return false;
  }
  if (toStr) {
    const to = parseDDMMYYYY(toStr);
    if (to && target > to) return false;
  }
  return true;
}

export function toInputDateValue(ddmmyyyy: string): string {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(ddmmyyyy.trim());
  if (!m) return '';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function fromInputDateValue(yyyymmdd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyymmdd.trim());
  if (!m) return formatDateDDMMYYYY();
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export function formatPKTDateTime(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Karachi',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
    return `${get('day')}.${get('month')}.${get('year')} ${get('hour')}:${get('minute')} PKT`;
  } catch {
    return `${formatDateDDMMYYYY(date)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} PKT`;
  }
}
