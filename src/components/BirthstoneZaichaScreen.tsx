import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Clock,
  Coins,
  Download,
  Gem,
  Heart,
  HeartPulse,
  Lightbulb,
  MessageCircle,
  RotateCcw,
  Sparkles,
  Star,
  User,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  buildZaichaWhatsAppUrl,
  formatIsoToDDMMYYYYSlash,
  generateZaichaResult,
  ZAICHA_DISCLAIMER,
  type ZaichaResult,
} from '../utils/birthstoneData';
import { useUI } from '../utils/i18n';
import { UrduHurufGemstoneTab } from './UrduHurufGemstoneTab';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function sanitizePdfFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `Zaicha-${cleaned || 'Report'}.pdf`;
}

function exportZaichaPdf(result: ZaichaResult): void {
  const z = result.zodiac;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const paintPageBackground = () => {
    doc.setFillColor(15, 8, 36);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setDrawColor(212, 175, 55);
    doc.setLineWidth(0.5);
    doc.rect(6, 6, pageW - 12, pageH - 12);
    doc.setDrawColor(126, 34, 206);
    doc.setLineWidth(0.25);
    doc.rect(8, 8, pageW - 16, pageH - 16);
  };

  paintPageBackground();

  // Royal top header banner
  doc.setFillColor(29, 15, 66);
  doc.roundedRect(margin, 13, contentW, 28, 3, 3, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, 13, contentW, 28, 3, 3, 'S');

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('BIRTHSTONE & ZAICHA', pageW / 2, 24, { align: 'center' });

  doc.setTextColor(233, 213, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${result.fullName}  |  ${z.englishName} / ${z.romanUrduName}  |  ${z.birthstoneEn} (${z.birthstoneRoman})`, pageW / 2, 32, {
    align: 'center',
  });
  doc.setTextColor(196, 181, 253);
  doc.setFontSize(8.5);
  doc.text(`Date of Birth: ${result.dobDisplay}   |   Age: ${result.age} Saal${result.gender ? `   |   ${result.gender}` : ''}${result.birthTime ? `   |   Time: ${result.birthTime}` : ''}`, pageW / 2, 37.5, {
    align: 'center',
  });

  let y = 47;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 18) {
      doc.addPage();
      paintPageBackground();
      y = 16;
    }
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(12);
    doc.setFillColor(46, 16, 101);
    doc.roundedRect(margin, y, contentW, 7.5, 1.5, 1.5, 'F');
    doc.setDrawColor(212, 175, 55);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentW, 7.5, 1.5, 1.5, 'S');
    doc.setTextColor(250, 204, 21);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(title, margin + 4, y + 5.1);
    y += 10.5;
  };

  // A) Basic Info Card with glossy stone circle
  drawSectionHeader('A) BASIC INFO & LUCKY GUIDE');
  const basicH = 38;
  doc.setFillColor(24, 13, 54);
  doc.roundedRect(margin, y, contentW, basicH, 2.5, 2.5, 'F');
  doc.setDrawColor(147, 51, 234);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, basicH, 2.5, 2.5, 'S');

  // Glossy colored stone circle
  const cx = margin + 20;
  const cy = y + basicH / 2;
  const [sr, sg, sb] = hexToRgb(z.stoneShadowColor);
  const [pr, pg, pb] = hexToRgb(z.stonePrimaryColor);
  const [hr, hg, hb] = hexToRgb(z.stoneHighlightColor);
  doc.setFillColor(sr, sg, sb);
  doc.circle(cx, cy, 12.5, 'F');
  doc.setFillColor(pr, pg, pb);
  doc.circle(cx - 1, cy - 1, 10.2, 'F');
  doc.setFillColor(hr, hg, hb);
  doc.circle(cx - 4, cy - 4.2, 3.2, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.6);
  doc.circle(cx, cy, 13, 'S');

  const tx = margin + 39;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(`Star: ${z.englishName} / ${z.romanUrduName}`, tx, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(216, 180, 254);
  doc.text(`Date Range: ${z.dateRange}`, tx, y + 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(250, 204, 21);
  doc.text(`Birthstone: ${z.birthstoneEn} / ${z.birthstoneRoman}`, tx, y + 20.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(241, 245, 249);
  doc.text(`Lucky Number: ${z.luckyNumber}`, tx, y + 27);
  doc.text(`Lucky Color: ${z.luckyColor}`, tx + 42, y + 27);
  doc.text(`Lucky Day: ${z.luckyDay}`, tx, y + 32.5);

  y += basicH + 6;

  // B) Birthstone Detail Card
  drawSectionHeader('B) BIRTHSTONE DETAIL');
  const benefitLines = doc.splitTextToSize(z.stoneBenefit, contentW - 8);
  const stoneH = benefitLines.length * 4.7 + 19;
  ensureSpace(stoneH + 4);
  doc.setFillColor(24, 13, 54);
  doc.roundedRect(margin, y, contentW, stoneH, 2.5, 2.5, 'F');
  doc.setDrawColor(147, 51, 234);
  doc.roundedRect(margin, y, contentW, stoneH, 2.5, 2.5, 'S');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(241, 245, 249);
  doc.text(benefitLines, margin + 4, y + 7);

  const metaY = y + benefitLines.length * 4.7 + 10.5;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(8.8);
  doc.text(`Pehnne Ka Din: ${z.wearDay}`, margin + 4, metaY);
  doc.text(`Ungli (Finger): ${z.wearFinger}`, margin + 4, metaY + 5.2);

  y += stoneH + 6;

  // C) Personality & Past
  drawSectionHeader('C) PERSONALITY & PAST SE RELATED BATAIN');
  const pointLinesArr = z.naturePoints.map((pt, i) =>
    doc.splitTextToSize(`${i + 1}. ${pt}`, contentW - 8),
  );
  const totalPointLines = pointLinesArr.reduce((acc, l) => acc + l.length, 0);
  const pastLines = doc.splitTextToSize(z.pastChallenges, contentW - 8);
  const persH = totalPointLines * 4.5 + pastLines.length * 4.6 + 17;
  ensureSpace(persH + 4);

  doc.setFillColor(24, 13, 54);
  doc.roundedRect(margin, y, contentW, persH, 2.5, 2.5, 'F');
  doc.setDrawColor(147, 51, 234);
  doc.roundedRect(margin, y, contentW, persH, 2.5, 2.5, 'S');

  let py = y + 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(241, 245, 249);
  pointLinesArr.forEach((lines) => {
    doc.text(lines, margin + 4, py);
    py += lines.length * 4.5;
  });

  py += 2.5;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(216, 180, 254);
  doc.text('Past Experiences / Guzra Waqt:', margin + 4, py);
  py += 5;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(226, 232, 240);
  doc.text(pastLines, margin + 4, py);

  y += persH + 6;

  // D) Future Prediction
  drawSectionHeader('D) FUTURE PREDICTION');
  const monthItems: { label: string; text: string }[] = [
    { label: 'Paisa (Finance)', text: z.monthlyPrediction.paisa },
    { label: 'Sehat (Health)', text: z.monthlyPrediction.sehat },
    { label: 'Kaam (Work / Career)', text: z.monthlyPrediction.kaam },
    { label: 'Mohabbat (Relationships)', text: z.monthlyPrediction.mohabbat },
  ];

  const colGap = 4;
  const colW = (contentW - colGap) / 2;

  for (let row = 0; row < 2; row++) {
    const left = monthItems[row * 2];
    const right = monthItems[row * 2 + 1];
    const lLines = doc.splitTextToSize(left.text, colW - 6);
    const rLines = doc.splitTextToSize(right.text, colW - 6);
    const boxH = Math.max(lLines.length, rLines.length) * 4.4 + 10;
    ensureSpace(boxH + 4);

    [
      { item: left, lines: lLines, x: margin },
      { item: right, lines: rLines, x: margin + colW + colGap },
    ].forEach(({ item, lines, x }) => {
      doc.setFillColor(30, 16, 68);
      doc.roundedRect(x, y, colW, boxH, 2, 2, 'F');
      doc.setDrawColor(168, 85, 247);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, y, colW, boxH, 2, 2, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(250, 204, 21);
      doc.text(item.label, x + 3, y + 5.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(241, 245, 249);
      doc.text(lines, x + 3, y + 10);
    });

    y += boxH + 3.5;
  }

  // Yearly Prediction
  const yrLines = doc.splitTextToSize(z.yearlyPrediction, contentW - 8);
  const yrH = yrLines.length * 4.6 + 11;
  ensureSpace(yrH + 4);
  doc.setFillColor(38, 19, 82);
  doc.roundedRect(margin, y, contentW, yrH, 2.5, 2.5, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, yrH, 2.5, 2.5, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(250, 204, 21);
  doc.text('Is Saal Ki Prediction:', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.9);
  doc.setTextColor(241, 245, 249);
  doc.text(yrLines, margin + 4, y + 10.8);
  y += yrH + 4;

  // Advice Line
  const advLines = doc.splitTextToSize(z.adviceLine, contentW - 8);
  const advH = advLines.length * 4.6 + 6;
  ensureSpace(advH + 10);
  doc.setFillColor(68, 46, 10);
  doc.roundedRect(margin, y, contentW, advH, 2, 2, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.roundedRect(margin, y, contentW, advH, 2, 2, 'S');
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(9);
  doc.setTextColor(254, 240, 138);
  doc.text(advLines, margin + 4, y + 5.5);

  // Disclaimer footer on final page
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(196, 181, 253);
  doc.text(result.disclaimer, pageW / 2, pageH - 11, { align: 'center' });

  doc.save(sanitizePdfFilename(result.fullName));
}

export const BirthstoneZaichaScreen: React.FC = () => {
  const { language } = useUI();
  const [activeTab, setActiveTab] = useState<'dob' | 'urdu_huruf'>('dob');
  const [fullName, setFullName] = useState('');
  const [dobIso, setDobIso] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | ''>('');
  const [birthTime, setBirthTime] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<ZaichaResult | null>(null);

  const dobPreview = useMemo(() => (dobIso ? formatIsoToDDMMYYYYSlash(dobIso) : ''), [dobIso]);
  const whatsappUrl = useMemo(() => (result ? buildZaichaWhatsAppUrl(result) : '#'), [result]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = fullName.trim();
    if (!cleanedName) {
      setErrorMsg(
        language === 'ur'
          ? 'براہ کرم اپنا پورا نام لکھیں۔'
          : 'Baraye meherbani apna Full Name likhein.',
      );
      return;
    }
    if (!dobIso) {
      setErrorMsg(
        language === 'ur'
          ? 'براہ کرم اپنی تاریخِ پیدائش منتخب کریں۔'
          : 'Baraye meherbani apni Date of Birth select karein.',
      );
      return;
    }
    try {
      const next = generateZaichaResult({
        fullName: cleanedName,
        dobIso,
        gender,
        birthTime,
      });
      setErrorMsg('');
      setResult(next);
    } catch {
      setErrorMsg(
        language === 'ur'
          ? 'تاریخِ پیدائش درست نہیں ہے۔ دوبارہ منتخب کریں۔'
          : 'Date of Birth sahi nahi hai. Dobara select karein.',
      );
    }
  };

  const handleReset = () => {
    setResult(null);
    setErrorMsg('');
  };

  const handleDownloadPdf = () => {
    if (!result) return;
    exportZaichaPdf(result);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-8">
      {/* Royal Dark + Gold + Purple Container */}
      <div className="keep-white-text relative overflow-hidden rounded-3xl border border-[#D4AF37]/45 bg-gradient-to-br from-[#0F0824] via-[#1B0F3D] to-[#2B1259] text-slate-100 shadow-2xl">
        {/* Decorative ambient glow circles */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-500/15 blur-3xl" />

        {/* Top Royal Header */}
        <div className="relative border-b border-[#D4AF37]/25 px-5 py-6 sm:px-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-br from-[#D4AF37]/25 to-purple-700/35 shadow-lg shadow-amber-500/15">
            <Star className="h-7 w-7 text-[#F4D06F]" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F6D97A]">
            Birthstone &amp; Zaicha
          </h1>
          <p className="mt-1 text-base font-medium text-purple-200" dir="rtl">
            برتھ اسٹون اور زائچہ
          </p>
          <p className="mt-1.5 text-xs sm:text-sm text-purple-200/80">
            Apni tareekh-e-paidaish se apna sitara, birthstone aur mukammal zaicha jaanein
          </p>
        </div>

        {/* Body */}
        <div className="relative p-5 sm:p-8 space-y-6">
          {/* 2 Royal Tabs */}
          <div className="max-w-xl mx-auto grid grid-cols-2 gap-2 rounded-2xl border border-[#D4AF37]/35 bg-[#12092B]/90 p-1.5 shadow-inner">
            <button
              type="button"
              onClick={() => setActiveTab('dob')}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === 'dob'
                  ? 'border border-[#F6D97A]/70 bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#E6BE4C] text-[#12092B] shadow-md'
                  : 'border border-transparent text-purple-200 hover:bg-purple-900/40 hover:text-white'
              }`}
            >
              <Calendar className="h-4 w-4 shrink-0" />
              <span>Date of Birth Se</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('urdu_huruf')}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === 'urdu_huruf'
                  ? 'border border-[#F6D97A]/70 bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#E6BE4C] text-[#12092B] shadow-md'
                  : 'border border-transparent text-purple-200 hover:bg-purple-900/40 hover:text-white'
              }`}
            >
              <Gem className="h-4 w-4 shrink-0" />
              <span>Naam Ke Urdu Huruf Se</span>
            </button>
          </div>

          {activeTab === 'urdu_huruf' ? (
            <UrduHurufGemstoneTab />
          ) : !result ? (
            /* INPUT FORM */
            <form onSubmit={handleSubmit} className="max-w-xl mx-auto space-y-5">
              <div className="rounded-2xl border border-purple-500/35 bg-[#12092B]/80 p-5 sm:p-6 space-y-4 shadow-inner">
                {/* Full Name */}
                <div>
                  <label className="mb-1.5 flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#F6D97A]">
                    <User className="h-4 w-4" />
                    <span>Full Name *</span>
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Maslan: Ahmed"
                    className="w-full rounded-xl border border-purple-400/40 bg-[#1B1040] px-4 py-3 text-sm text-white placeholder-purple-300/50 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/30"
                  />
                </div>

                {/* Date of Birth */}
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs sm:text-sm font-semibold text-[#F6D97A]">
                    <span className="flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      <span>Date of Birth (DD/MM/YYYY) *</span>
                    </span>
                    {dobPreview && (
                      <span className="rounded-md border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 py-0.5 text-[11px] text-[#FDE68A]">
                        {dobPreview}
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={dobIso}
                    onChange={(e) => setDobIso(e.target.value)}
                    max={new Date().toISOString().slice(0, 10)}
                    className="w-full rounded-xl border border-purple-400/40 bg-[#1B1040] px-4 py-3 text-sm text-white focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/30 [color-scheme:dark]"
                  />
                </div>

                {/* Gender + Birth Time (Optional) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs sm:text-sm font-semibold text-purple-200">
                      Gender (Optional)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['Male', 'Female'] as const).map((g) => {
                        const active = gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGender(active ? '' : g)}
                            className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-semibold transition ${
                              active
                                ? 'border-[#D4AF37] bg-gradient-to-r from-[#D4AF37]/25 to-purple-600/35 text-[#FDE68A] shadow'
                                : 'border-purple-400/30 bg-[#1B1040] text-purple-200 hover:border-purple-400/60'
                            }`}
                          >
                            {g}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-purple-200">
                      <Clock className="h-3.5 w-3.5 text-[#F4D06F]" />
                      <span>Birth Time (Optional)</span>
                    </label>
                    <input
                      type="time"
                      value={birthTime}
                      onChange={(e) => setBirthTime(e.target.value)}
                      className="w-full rounded-xl border border-purple-400/40 bg-[#1B1040] px-4 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/30 [color-scheme:dark]"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-amber-400/50 bg-amber-900/30 px-3.5 py-2.5 text-xs sm:text-sm text-amber-200">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#F6D97A]/60 bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#E6BE4C] px-5 py-3.5 text-sm sm:text-base font-extrabold text-[#12092B] shadow-lg shadow-amber-500/20 hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
                >
                  <Sparkles className="h-5 w-5" />
                  <span>Mera Zaicha Dekho</span>
                </button>
              </div>

              <p className="text-center text-xs text-purple-200/75 italic">{ZAICHA_DISCLAIMER}</p>
            </form>
          ) : (
            /* RESULT PAGE */
            <div className="space-y-5">
              {/* Action Buttons Bar */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/60 bg-gradient-to-r from-emerald-600 to-green-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md hover:brightness-110 transition"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>WhatsApp Pe Bhejo</span>
                </a>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#F6D97A]/70 bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#E6BE4C] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#12092B] shadow-md hover:brightness-110 transition cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>PDF Download Karo</span>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-purple-400/50 bg-[#1B1040] px-4 py-2.5 text-xs sm:text-sm font-semibold text-purple-100 hover:bg-purple-900/50 transition cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Naya Zaicha Banao</span>
                </button>
              </div>

              {/* A) BASIC INFO CARD */}
              <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#140A30]/90 p-5 sm:p-6 shadow-xl">
                <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D06F]">
                  <Star className="h-4 w-4" />
                  <span>A) Basic Info &amp; Sitara</span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-6">
                  {/* Glossy photo-like Birthstone Orb */}
                  <div className="flex flex-col items-center shrink-0">
                    <div
                      className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-full border-2 border-[#D4AF37]/80 p-1 shadow-2xl"
                      style={{
                        boxShadow: `0 0 36px ${result.zodiac.stonePrimaryColor}55, 0 8px 24px rgba(0,0,0,0.6)`,
                      }}
                    >
                      <div
                        className="h-full w-full rounded-full relative overflow-hidden"
                        style={{
                          background: `radial-gradient(circle at 32% 28%, ${result.zodiac.stoneHighlightColor} 0%, ${result.zodiac.stonePrimaryColor} 42%, ${result.zodiac.stoneShadowColor} 88%)`,
                        }}
                      >
                        {/* Specular gem shine */}
                        <div className="absolute top-3 left-5 h-7 w-11 -rotate-12 rounded-full bg-white/50 blur-[3px]" />
                        <div className="absolute bottom-3 right-5 h-4 w-8 rotate-12 rounded-full bg-white/20 blur-[4px]" />
                        <div className="absolute inset-0 flex items-center justify-center text-4xl font-bold text-white/80 drop-shadow-md select-none">
                          {result.zodiac.symbol}
                        </div>
                      </div>
                    </div>
                    <span className="mt-2.5 text-sm font-bold text-[#FDE68A] text-center">
                      {result.zodiac.birthstoneEn} / {result.zodiac.birthstoneRoman}
                    </span>
                    <span className="text-sm text-purple-200" dir="rtl">
                      {result.zodiac.birthstoneUr}
                    </span>
                  </div>

                  {/* Personal + Zodiac Details */}
                  <div className="flex-1 w-full text-center sm:text-left space-y-3">
                    <div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                        {result.fullName}
                      </h2>
                      <p className="mt-1 text-xs sm:text-sm text-purple-200/90">
                        DOB: <span className="font-semibold text-white">{result.dobDisplay}</span>
                        {' • '}Age:{' '}
                        <span className="font-semibold text-white">{result.age} Saal</span>
                        {result.gender ? ` • ${result.gender}` : ''}
                        {result.birthTime ? ` • ${result.birthTime}` : ''}
                      </p>
                    </div>

                    <div className="inline-flex flex-wrap items-center justify-center sm:justify-start gap-2 rounded-xl border border-purple-400/40 bg-purple-950/60 px-4 py-2">
                      <span className="text-2xl text-[#F4D06F]">{result.zodiac.symbol}</span>
                      <span className="text-base sm:text-lg font-bold text-[#FDE68A]">
                        {result.zodiac.englishName} / {result.zodiac.romanUrduName}
                      </span>
                      <span className="text-lg font-semibold text-purple-100" dir="rtl">
                        ({result.zodiac.urduName})
                      </span>
                      <span className="text-xs text-purple-300 w-full sm:w-auto">
                        {result.zodiac.dateRange}
                      </span>
                    </div>

                    {/* Lucky Stats */}
                    <div className="grid grid-cols-3 gap-2.5 pt-1">
                      <div className="rounded-xl border border-[#D4AF37]/30 bg-[#1B1040] px-2.5 py-2.5 text-center">
                        <div className="text-[10px] uppercase tracking-wider text-purple-300">
                          Lucky Number
                        </div>
                        <div className="mt-0.5 text-sm sm:text-base font-extrabold text-[#FDE68A]">
                          {result.zodiac.luckyNumber}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#D4AF37]/30 bg-[#1B1040] px-2.5 py-2.5 text-center">
                        <div className="text-[10px] uppercase tracking-wider text-purple-300">
                          Lucky Color
                        </div>
                        <div className="mt-0.5 text-xs sm:text-sm font-bold text-[#FDE68A]">
                          {result.zodiac.luckyColor}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#D4AF37]/30 bg-[#1B1040] px-2.5 py-2.5 text-center">
                        <div className="text-[10px] uppercase tracking-wider text-purple-300">
                          Lucky Day
                        </div>
                        <div className="mt-0.5 text-xs sm:text-sm font-bold text-[#FDE68A]">
                          {result.zodiac.luckyDay}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* B) BIRTHSTONE DETAIL CARD */}
              <div className="rounded-2xl border border-purple-500/40 bg-[#140A30]/90 p-5 sm:p-6 shadow-xl space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D06F]">
                  <Gem className="h-4 w-4" />
                  <span>
                    B) Birthstone Detail — {result.zodiac.birthstoneEn} /{' '}
                    {result.zodiac.birthstoneRoman} ({result.zodiac.birthstoneUr})
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-100">
                  {result.zodiac.stoneBenefit}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-purple-400/30 bg-[#1C1142] p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[#F4D06F]">
                      Kis Din Pehnein
                    </div>
                    <div className="mt-1 text-sm text-white font-medium">
                      {result.zodiac.wearDay}
                    </div>
                  </div>
                  <div className="rounded-xl border border-purple-400/30 bg-[#1C1142] p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[#F4D06F]">
                      Kis Ungli Me Pehnein
                    </div>
                    <div className="mt-1 text-sm text-white font-medium">
                      {result.zodiac.wearFinger}
                    </div>
                  </div>
                </div>
              </div>

              {/* C) PERSONALITY - PAST SE RELATED BATAIN */}
              <div className="rounded-2xl border border-purple-500/40 bg-[#140A30]/90 p-5 sm:p-6 shadow-xl space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D06F]">
                  <Sparkles className="h-4 w-4" />
                  <span>C) Personality — Past Se Related Batain</span>
                </div>

                <ul className="space-y-2.5">
                  {result.zodiac.naturePoints.map((pt, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 rounded-xl border border-purple-400/20 bg-[#1B1040]/90 px-3.5 py-2.5 text-sm text-slate-100"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/20 text-[11px] font-bold text-[#FDE68A] border border-[#D4AF37]/50">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{pt}</span>
                    </li>
                  ))}
                </ul>

                <div className="rounded-xl border border-purple-400/30 bg-purple-950/50 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-purple-200 mb-1.5">
                    Guzra Waqt / Past Experiences
                  </div>
                  <p className="text-sm leading-relaxed text-purple-100/95">
                    {result.zodiac.pastChallenges}
                  </p>
                </div>
              </div>

              {/* D) FUTURE PREDICTION */}
              <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#140A30]/90 p-5 sm:p-6 shadow-xl space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D06F]">
                  <Calendar className="h-4 w-4" />
                  <span>D) Future Prediction — Is Mahine Aur Is Saal</span>
                </div>

                {/* Monthly 4 mini cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-purple-400/35 bg-[#1D1142] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FDE68A]">
                      <Coins className="h-4 w-4" />
                      <span>Paisa (Finance)</span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-100">
                      {result.zodiac.monthlyPrediction.paisa}
                    </p>
                  </div>

                  <div className="rounded-xl border border-purple-400/35 bg-[#1D1142] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FDE68A]">
                      <HeartPulse className="h-4 w-4" />
                      <span>Sehat (Health)</span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-100">
                      {result.zodiac.monthlyPrediction.sehat}
                    </p>
                  </div>

                  <div className="rounded-xl border border-purple-400/35 bg-[#1D1142] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FDE68A]">
                      <Briefcase className="h-4 w-4" />
                      <span>Kaam (Work / Business)</span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-100">
                      {result.zodiac.monthlyPrediction.kaam}
                    </p>
                  </div>

                  <div className="rounded-xl border border-purple-400/35 bg-[#1D1142] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FDE68A]">
                      <Heart className="h-4 w-4" />
                      <span>Mohabbat (Relationships)</span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-100">
                      {result.zodiac.monthlyPrediction.mohabbat}
                    </p>
                  </div>
                </div>

                {/* Yearly Prediction */}
                <div className="rounded-xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#231254] to-[#1A0E3D] p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#F4D06F] mb-1.5">
                    Is Saal Ki Prediction
                  </div>
                  <p className="text-sm leading-relaxed text-slate-100">
                    {result.zodiac.yearlyPrediction}
                  </p>
                </div>

                {/* Advice / Naseehat */}
                <div className="flex items-start gap-3 rounded-xl border border-[#D4AF37]/50 bg-gradient-to-r from-amber-900/35 via-amber-800/25 to-purple-900/35 p-4">
                  <Lightbulb className="h-5 w-5 shrink-0 text-[#FDE68A] mt-0.5" />
                  <p className="text-sm font-semibold text-[#FEF08A] leading-relaxed">
                    {result.zodiac.adviceLine}
                  </p>
                </div>
              </div>

              {/* Footer Disclaimer */}
              <p className="text-center text-xs text-purple-200/80 italic pt-1">
                {result.disclaimer}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
