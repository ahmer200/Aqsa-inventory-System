import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { getCachedGmailToken, requestGmailSendToken } from '../config/firebaseConfig';
import {
  type EmergencyBackupArchive,
  type EmergencyStepId,
  type EmergencyStepStatus,
  executeEmergencyBackupAndReset,
  triggerDownloadZip,
} from '../services/emergencyBackupService';
import type { ABMSDatabase, LanguageOption, ThemeMode, UserAccount } from '../types/abms';
import { verifyPassword } from '../utils/authCrypto';

interface EmergencyBackupResetCardProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  theme: ThemeMode;
  language: LanguageOption;
  onEmergencyResetAll: () => Promise<void>;
  onLogAudit: (action: string) => void;
}

const STEP_LABELS: Record<EmergencyStepId, { en: string; ur: string }> = {
  backup: {
    en: 'Creating complete backup (.zip with Excel + full data)...',
    ur: 'مکمل بیک اپ بن رہا ہے (Excel + مکمل ڈیٹا ZIP)...',
  },
  email: {
    en: 'Sending backup email to your login ID...',
    ur: 'آپ کی لاگ ان ای میل پر بیک اپ بھیجا جا رہا ہے...',
  },
  reset: {
    en: 'Removing company data & settings...',
    ur: 'کمپنی کا ڈیٹا اور سیٹنگز صاف کی جا رہی ہیں...',
  },
  done: {
    en: 'Done — backup emailed and workspace reset.',
    ur: 'ہو گیا — بیک اپ ای میل کر کے کمپنی ری سیٹ کر دی گئی۔',
  },
};

export const EmergencyBackupResetCard: React.FC<EmergencyBackupResetCardProps> = ({
  db,
  currentUser,
  theme,
  language,
  onEmergencyResetAll,
  onLogAudit,
}) => {
  const isUr = language === 'ur';
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [keyword, setKeyword] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastArchive, setLastArchive] = useState<EmergencyBackupArchive | null>(null);
  const [statusBanner, setStatusBanner] = useState('');
  const [stepStates, setStepStates] = useState<
    Record<EmergencyStepId, { status: EmergencyStepStatus; detail?: string }>
  >({
    backup: { status: 'pending' },
    email: { status: 'pending' },
    reset: { status: 'pending' },
    done: { status: 'pending' },
  });

  const resetModal = () => {
    setStage(1);
    setKeyword('');
    setPassword('');
    setError('');
    setBusy(false);
    setLastArchive(null);
    setStepStates({
      backup: { status: 'pending' },
      email: { status: 'pending' },
      reset: { status: 'pending' },
      done: { status: 'pending' },
    });
  };

  const openModal = () => {
    resetModal();
    setOpen(true);
  };

  const handleStep2Continue = () => {
    setError('');
    if (keyword.trim() !== 'EMERGENCY') {
      setError(
        isUr
          ? 'جاری رکھنے کے لیے بڑے حروف میں بالکل EMERGENCY لکھیں۔'
          : 'Please type EMERGENCY in exact capital letters to continue.',
      );
      return;
    }
    setStage(3);
  };

  const handleRunEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (currentUser.passwordHash && currentUser.passwordSalt) {
      const ok = await verifyPassword(
        password,
        currentUser.passwordHash,
        currentUser.passwordSalt,
      );
      if (!ok) {
        setError(
          isUr
            ? 'لاگ ان پاس ورڈ غلط ہے۔ کوئی ڈیٹا حذف نہیں کیا گیا۔'
            : 'Incorrect login password. No data was deleted.',
        );
        return;
      }
    } else if (password.trim().toLowerCase() !== currentUser.email.toLowerCase()) {
      setError(
        isUr
          ? 'تصدیق کے لیے اپنا لاگ ان ای میل بالکل ویسا ہی لکھیں۔'
          : 'Please enter your exact login email to confirm.',
      );
      return;
    }

    setStage(4);
    setBusy(true);
    setStepStates({
      backup: { status: 'pending' },
      email: { status: 'pending' },
      reset: { status: 'pending' },
      done: { status: 'pending' },
    });

    const result = await executeEmergencyBackupAndReset({
      db,
      currentUser,
      theme,
      language,
      getAccessToken: async () => {
        const cached = getCachedGmailToken();
        if (cached) return cached;
        return await requestGmailSendToken(currentUser.email);
      },
      onResetAll: async () => {
        await onEmergencyResetAll();
      },
      onProgress: (upd) => {
        setStepStates((prev) => ({
          ...prev,
          [upd.step]: { status: upd.status, detail: upd.detail },
        }));
      },
    });

    setBusy(false);
    if (result.archive) {
      setLastArchive(result.archive);
    }

    if (!result.ok) {
      setError(
        result.error ||
          (isUr
            ? 'بیک اپ یا ای میل ناکام ہوئی — آپ کا ڈیٹا بالکل محفوظ ہے اور حذف نہیں ہوا۔'
            : 'Backup or email failed — your data was NOT deleted and remains completely safe.'),
      );
      onLogAudit(`Emergency Backup & Reset ABORTED (data preserved): ${result.error || 'Unknown error'}`);
      return;
    }

    setStatusBanner(
      isUr
        ? `مکمل بیک اپ (${result.archive?.filename}) ای میل ${currentUser.email} پر بھیج دیا گیا اور صرف اس کمپنی کا ڈیٹا صاف کر دیا گیا۔`
        : `Complete backup (${result.archive?.filename}) emailed to ${currentUser.email} and workspace reset cleanly.`,
    );
  };

  const renderStepIcon = (status: EmergencyStepStatus) => {
    if (status === 'done') return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
    if (status === 'error') return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
    if (status === 'active') return <Loader2 className="w-4 h-4 text-[#D4AF37] animate-spin shrink-0" />;
    return <span className="h-4 w-4 rounded-full border border-slate-500 shrink-0 inline-block" />;
  };

  return (
    <>
      <div className="rounded-xl border-2 border-red-500 bg-red-950/45 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2 text-red-200">
            <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
            <h3 className="text-base font-extrabold">
              {isUr ? 'ایمرجنسی بیک اپ اور ری سیٹ' : 'Emergency Backup & Reset'}
            </h3>
          </div>
          <p className="text-xs text-red-100/85 leading-relaxed">
            {isUr
              ? 'پہلے پوری ایپ کا مکمل ZIP بیک اپ (Excel + تمام ڈیٹا، سیٹنگز، لوگو، اکاؤنٹس، کیری انوائسز، صارفین) بنا کر آپ کی لاگ ان ای میل پر بھیجتا ہے۔ ای میل کامیاب ہونے کے بعد ہی صرف اس کمپنی کا ڈیٹا اور سیٹنگز صاف ہوں گی۔ اگر بیک اپ یا ای میل ناکام ہو تو کچھ بھی ڈیلیٹ نہیں ہوگا۔'
              : `Creates a complete ZIP archive (Excel workbook + full restorable JSON with settings, logo, accounts, Carry Invoices, users, theme & language) and emails it to ${currentUser.email}. Data & settings for THIS company are removed ONLY after Gmail confirms delivery. If backup or email fails, nothing is deleted.`}
          </p>
          {statusBanner && (
            <p className="text-xs font-semibold text-emerald-300 pt-1">{statusBanner}</p>
          )}
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2.5 rounded-xl bg-red-600 hover:bg-red-700 border border-red-300/60 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg min-h-[48px] shrink-0"
        >
          <ShieldAlert className="w-5 h-5" />
          {isUr ? 'ایمرجنسی بیک اپ اور ری سیٹ' : 'Emergency Backup & Reset'}
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border-2 border-red-500 bg-[#13233F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-red-300">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-extrabold">
                  {isUr ? 'ایمرجنسی بیک اپ اور ری سیٹ' : 'Emergency Backup & Reset'}
                </h3>
              </div>
              {!busy && (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 text-slate-300 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {stage === 1 && (
              <div className="space-y-3 text-xs text-slate-200">
                <div className="rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-red-100 leading-relaxed space-y-1.5">
                  <p className="font-bold">
                    {isUr ? 'بہت اہم انتباہ!' : 'CRITICAL SAFETY WARNING'}
                  </p>
                  <p>
                    {isUr
                      ? `مکمل بیک اپ ZIP فائل آپ کی لاگ ان ای میل (${currentUser.email}) پر بھیجی جائے گی۔ ای میل کی تصدیق کے بعد ہی صرف اس کمپنی کا تمام ڈیٹا اور سیٹنگز صاف کی جائیں گی۔`
                      : `A full ZIP backup (Excel + complete JSON) will be emailed to your login ID (${currentUser.email}). ONLY after confirmed email delivery will THIS company's data and settings be removed.`}
                  </p>
                  <p className="font-semibold text-amber-200">
                    {isUr
                      ? 'دوسری کمپنیز کا ڈیٹا بالکل محفوظ رہے گا۔ اگر بیک اپ یا ای میل ناکام ہو تو ڈیٹا بالکل حذف نہیں ہوگا۔'
                      : 'Other companies are never touched. If backup or email fails, zero data is deleted.'}
                  </p>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    {isUr ? 'منسوخ کریں' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage(2)}
                    className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white"
                  >
                    {isUr ? 'آگے بڑھیں (1/3)' : 'Continue (1/3)'}
                  </button>
                </div>
              </div>
            )}

            {stage === 2 && (
              <div className="space-y-3 text-xs text-slate-200">
                <p>
                  {isUr
                    ? 'تصدیق کے لیے نیچے بڑے حروف میں EMERGENCY لکھیں:'
                    : 'Type EMERGENCY in exact capital letters to continue:'}
                </p>
                <input
                  type="text"
                  dir="ltr"
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setError('');
                  }}
                  placeholder="EMERGENCY"
                  className="w-full rounded-lg border border-red-500/60 bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                />
                {error && <p className="text-xs font-semibold text-red-300">{error}</p>}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setStage(1)}
                    className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    {isUr ? 'واپس' : 'Back'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStep2Continue}
                    className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white"
                  >
                    {isUr ? 'آگے بڑھیں (2/3)' : 'Continue (2/3)'}
                  </button>
                </div>
              </div>
            )}

            {stage === 3 && (
              <form onSubmit={handleRunEmergency} className="space-y-3 text-xs text-slate-200">
                <p>
                  {currentUser.passwordHash && currentUser.passwordSalt
                    ? isUr
                      ? 'آخری تصدیق کے لیے اپنا لاگ ان پاس ورڈ دوبارہ درج کریں:'
                      : 'Re-enter your login password for final confirmation:'
                    : isUr
                    ? `آخری تصدیق کے لیے اپنا ای میل (${currentUser.email}) درج کریں:`
                    : `Enter your exact login email (${currentUser.email}) for final confirmation:`}
                </p>
                <input
                  type={currentUser.passwordHash && currentUser.passwordSalt ? 'password' : 'email'}
                  dir="ltr"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder={
                    currentUser.passwordHash && currentUser.passwordSalt
                      ? 'Password'
                      : currentUser.email
                  }
                  className="w-full rounded-lg border border-red-500/60 bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  required
                />
                <p className="text-[11px] text-amber-200">
                  {isUr
                    ? 'اگلے قدم پر گوگل ای میل اجازت کی ونڈو کھل سکتی ہے تاکہ بیک اپ محفوظ طریقے سے بھیجا جا سکے۔'
                    : 'Next step may open the Google permission prompt to securely send the backup email.'}
                </p>
                {error && <p className="text-xs font-semibold text-red-300">{error}</p>}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setStage(2)}
                    className="rounded-lg border border-[#243B61] px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    {isUr ? 'واپس' : 'Back'}
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-extrabold text-white"
                  >
                    {isUr ? 'بیک اپ بھیجیں اور ری سیٹ کریں' : 'Final Confirm: Backup, Email & Reset'}
                  </button>
                </div>
              </form>
            )}

            {stage === 4 && (
              <div className="space-y-3 text-xs">
                <div className="space-y-2 rounded-xl border border-[#243B61] bg-[#0A1628] p-3.5">
                  {(['backup', 'email', 'reset', 'done'] as EmergencyStepId[]).map((sid) => {
                    const st = stepStates[sid];
                    return (
                      <div key={sid} className="flex items-start gap-2.5">
                        {renderStepIcon(st.status)}
                        <div className="min-w-0">
                          <div
                            className={`font-semibold ${
                              st.status === 'done'
                                ? 'text-emerald-300'
                                : st.status === 'error'
                                ? 'text-red-300'
                                : st.status === 'active'
                                ? 'text-[#D4AF37]'
                                : 'text-slate-400'
                            }`}
                          >
                            {isUr ? STEP_LABELS[sid].ur : STEP_LABELS[sid].en}
                          </div>
                          {st.detail && (
                            <div className="text-[10px] font-mono-num text-slate-400 break-all">
                              {st.detail}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {error && (
                  <p className="rounded-lg border border-red-500/50 bg-red-950/60 p-2.5 text-xs font-semibold text-red-200">
                    {error}
                  </p>
                )}

                {lastArchive && (
                  <button
                    type="button"
                    onClick={() => triggerDownloadZip(lastArchive)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-2 text-xs font-bold text-[#D4AF37]"
                  >
                    <Download className="w-4 h-4" />
                    {isUr ? `ZIP بیک اپ ڈاؤن لوڈ کریں (${lastArchive.filename})` : `Download ZIP Copy (${lastArchive.filename})`}
                  </button>
                )}

                {!busy && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#0A1628]"
                    >
                      {isUr ? 'بند کریں' : 'Close'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
