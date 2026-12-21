import JSZip from 'jszip';
import type { ABMSDatabase, LanguageOption, ThemeMode, UserAccount } from '../types/abms';
import { APP_VERSION } from '../utils/appVersion';
import { buildFullSoftwareWorkbookBuffer } from './excelExportService';

export type EmergencyStepId = 'backup' | 'email' | 'reset' | 'done';
export type EmergencyStepStatus = 'pending' | 'active' | 'done' | 'error';

export interface EmergencyProgressUpdate {
  step: EmergencyStepId;
  status: EmergencyStepStatus;
  detail?: string;
}

export interface EmergencyBackupArchive {
  filename: string;
  zipBytes: Uint8Array;
  excelFilename: string;
  jsonFilename: string;
  createdAtIso: string;
  displayDateTime: string;
  sizeBytes: number;
  fullSnapshot: {
    backupVersion: string;
    appVersion: string;
    createdAt: string;
    triggeredByEmail: string;
    triggeredByName: string;
    triggeredByRole: string;
    companyName: string;
    theme: ThemeMode;
    language: LanguageOption;
    database: ABMSDatabase;
  };
}

const MAX_GMAIL_ZIP_BYTES = 18 * 1024 * 1024; // Safety margin under Gmail 25MB raw message limit

export function formatEmergencyBackupFilename(companyName: string, now = new Date()): string {
  const safeCompany =
    (companyName || 'Company')
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)[0] || 'Company';
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  let hours = now.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${safeCompany}-Backup-${y}-${m}-${d}-${hours}${ampm}.zip`;
}

export function formatBackupDisplayDateTime(now = new Date()): string {
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${d}.${m}.${y} ${hours}:${mins} ${ampm}`;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function wrapBase6476(b64: string): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 76) {
    lines.push(b64.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  return uint8ToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeaderWord(text: string): string {
  const asciiOnly = /^[\x20-\x7E]*$/.test(text);
  if (asciiOnly) return text;
  const b64 = uint8ToBase64(new TextEncoder().encode(text));
  return `=?UTF-8?B?${b64}?=`;
}

export async function buildEmergencyBackupZip(params: {
  db: ABMSDatabase;
  currentUser: UserAccount;
  theme: ThemeMode;
  language: LanguageOption;
  now?: Date;
}): Promise<EmergencyBackupArchive> {
  const { db, currentUser, theme, language } = params;
  const now = params.now || new Date();
  const filename = formatEmergencyBackupFilename(db.settings.companyName, now);
  const displayDateTime = formatBackupDisplayDateTime(now);
  const safeBase = filename.replace(/\.zip$/i, '');
  const excelFilename = `${safeBase}.xlsx`;
  const jsonFilename = `${safeBase}.json`;

  const fullSnapshot = {
    backupVersion: '1.0',
    appVersion: APP_VERSION,
    createdAt: now.toISOString(),
    triggeredByEmail: currentUser.email,
    triggeredByName: currentUser.name,
    triggeredByRole: currentUser.role,
    companyName: db.settings.companyName,
    theme,
    language,
    database: db,
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(fullSnapshot, null, 2));
  const excelBytes = await buildFullSoftwareWorkbookBuffer(db, language);

  if (!excelBytes || excelBytes.byteLength === 0) {
    throw new Error('Excel workbook backup could not be generated.');
  }
  if (jsonBytes.byteLength === 0) {
    throw new Error('Complete JSON data backup could not be generated.');
  }

  const zip = new JSZip();
  zip.file(excelFilename, excelBytes);
  zip.file(jsonFilename, jsonBytes);
  zip.file(
    'README.txt',
    [
      `Emergency Backup — ${db.settings.companyName}`,
      `App Version: ${APP_VERSION}`,
      `Date/Time: ${displayDateTime}`,
      `Triggered By: ${currentUser.name} (${currentUser.role}) <${currentUser.email}>`,
      '',
      'Contents:',
      `1. ${excelFilename} — Complete Excel workbook (all sheets, Opening Balance, Bank/Easypaisa/JazzCash Accounts, Carry Invoices).`,
      `2. ${jsonFilename} — Full restorable JSON backup (database, settings, company info, logo, users/staff, theme, language).`,
      '',
      'To restore: Open Settings > Backup & Data Reset > Restore Backup JSON and select the .json file inside this archive.',
    ].join('\n'),
  );

  const zipBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  if (!zipBytes || zipBytes.byteLength === 0) {
    throw new Error('Backup ZIP archive was empty.');
  }
  if (zipBytes.byteLength > MAX_GMAIL_ZIP_BYTES) {
    throw new Error(
      `Backup ZIP is ${(zipBytes.byteLength / (1024 * 1024)).toFixed(1)} MB, which exceeds Gmail's safe attachment limit (18 MB). Please download it manually first.`,
    );
  }

  return {
    filename,
    zipBytes,
    excelFilename,
    jsonFilename,
    createdAtIso: now.toISOString(),
    displayDateTime,
    sizeBytes: zipBytes.byteLength,
    fullSnapshot,
  };
}

export function buildMimeMessageWithZip(params: {
  toEmail: string;
  companyName: string;
  triggeredByName: string;
  triggeredByEmail: string;
  triggeredByRole: string;
  displayDateTime: string;
  filename: string;
  zipBytes: Uint8Array;
}): string {
  const boundary = `emergency_bkp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const subject = `Emergency Backup — ${params.companyName} (${params.displayDateTime})`;
  const bodyLines = [
    `Emergency Backup & Reset archive for ${params.companyName}.`,
    '',
    `Company: ${params.companyName}`,
    `Date / Time: ${params.displayDateTime}`,
    `Triggered By: ${params.triggeredByName} (${params.triggeredByRole})`,
    `User ID / Email: ${params.triggeredByEmail}`,
    `App Version: ${APP_VERSION}`,
    `Attached File: ${params.filename}`,
    '',
    'Inside the ZIP file:',
    '- Full Excel Workbook (.xlsx)',
    '- Complete Restorable Backup (.json — includes all data, settings, company logo, accounts, opening balances, Carry Invoices, users/staff, theme & language)',
    '',
    'Keep this email safe so you can restore anytime.',
  ].join('\r\n');

  const bodyB64 = wrapBase6476(uint8ToBase64(new TextEncoder().encode(bodyLines)));
  const zipB64 = wrapBase6476(uint8ToBase64(params.zipBytes));

  return [
    `To: ${params.toEmail}`,
    `Subject: ${encodeMimeHeaderWord(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    bodyB64,
    '',
    `--${boundary}`,
    `Content-Type: application/zip; name="${params.filename}"`,
    `Content-Disposition: attachment; filename="${params.filename}"`,
    'Content-Transfer-Encoding: base64',
    '',
    zipB64,
    '',
    `--${boundary}--`,
  ].join('\r\n');
}

export async function sendEmergencyBackupEmail(params: {
  accessToken: string;
  archive: EmergencyBackupArchive;
  currentUser: UserAccount;
  companyName: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const { accessToken, archive, currentUser, companyName } = params;
  const doFetch = params.fetchImpl || fetch;
  if (!accessToken) {
    return { ok: false, error: 'Gmail permission is required before sending the emergency backup.' };
  }
  const toEmail = (currentUser.email || '').trim();
  if (!toEmail || !toEmail.includes('@')) {
    return { ok: false, error: 'No valid login email found to send backup to.' };
  }

  const rawMime = buildMimeMessageWithZip({
    toEmail,
    companyName,
    triggeredByName: currentUser.name,
    triggeredByEmail: toEmail,
    triggeredByRole: currentUser.role,
    displayDateTime: archive.displayDateTime,
    filename: archive.filename,
    zipBytes: archive.zipBytes,
  });

  const encodedRaw = utf8ToBase64Url(rawMime);
  const resp = await doFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: encodedRaw }),
  });

  if (!resp.ok) {
    let errDetail = `HTTP ${resp.status}`;
    try {
      const data = (await resp.json()) as { error?: { message?: string } };
      if (data?.error?.message) errDetail = data.error.message;
    } catch {
      // ignore json parse failure
    }
    return { ok: false, error: `Email send failed (${errDetail}). Data was NOT deleted.` };
  }

  const data = (await resp.json()) as { id?: string };
  if (!data?.id) {
    return { ok: false, error: 'Gmail did not confirm delivery. Data was NOT deleted.' };
  }
  return { ok: true, messageId: data.id };
}

export function triggerDownloadZip(archive: EmergencyBackupArchive): void {
  const bytesCopy = new Uint8Array(archive.zipBytes);
  const blob = new Blob([bytesCopy], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = archive.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Strictly atomic safety pipeline:
 * 1) Builds full ZIP (Excel + JSON + README)
 * 2) Sends email to logged-in user's address and waits for confirmed Gmail message ID
 * 3) ONLY after confirmed email delivery executes onResetAll()
 * If step 1 or 2 fails, onResetAll() is NEVER called.
 */
export async function executeEmergencyBackupAndReset(params: {
  db: ABMSDatabase;
  currentUser: UserAccount;
  theme: ThemeMode;
  language: LanguageOption;
  getAccessToken: () => Promise<string>;
  onResetAll: () => Promise<void>;
  onProgress?: (update: EmergencyProgressUpdate) => void;
  fetchImpl?: typeof fetch;
  buildZipImpl?: typeof buildEmergencyBackupZip;
}): Promise<{ ok: boolean; archive?: EmergencyBackupArchive; messageId?: string; error?: string }> {
  const emit = params.onProgress || (() => {});
  const buildZip = params.buildZipImpl || buildEmergencyBackupZip;

  // Step 1: Build complete backup ZIP
  emit({ step: 'backup', status: 'active' });
  let archive: EmergencyBackupArchive;
  try {
    archive = await buildZip({
      db: params.db,
      currentUser: params.currentUser,
      theme: params.theme,
      language: params.language,
    });
    emit({ step: 'backup', status: 'done', detail: archive.filename });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Backup creation failed.';
    emit({ step: 'backup', status: 'error', detail: msg });
    return { ok: false, error: msg };
  }

  // Step 2: Obtain Gmail token & send email
  emit({ step: 'email', status: 'active', detail: params.currentUser.email });
  try {
    const token = await params.getAccessToken();
    const sent = await sendEmergencyBackupEmail({
      accessToken: token,
      archive,
      currentUser: params.currentUser,
      companyName: params.db.settings.companyName,
      fetchImpl: params.fetchImpl,
    });
    if (!sent.ok) {
      emit({ step: 'email', status: 'error', detail: sent.error });
      return { ok: false, archive, error: sent.error };
    }
    emit({ step: 'email', status: 'done', detail: `${params.currentUser.email}` });

    // Step 3: ONLY AFTER email is confirmed, remove this company's data & settings
    emit({ step: 'reset', status: 'active' });
    await params.onResetAll();
    emit({ step: 'reset', status: 'done' });
    emit({ step: 'done', status: 'done' });
    return { ok: true, archive, messageId: sent.messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Email failed — data was NOT deleted.';
    emit({ step: 'email', status: 'error', detail: msg });
    return { ok: false, archive, error: `${msg} (Data was NOT deleted.)` };
  }
}
