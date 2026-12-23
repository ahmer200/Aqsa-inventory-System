import React, { useMemo, useState } from 'react';
import {
  Download,
  Gem,
  Lightbulb,
  MessageCircle,
  RotateCcw,
  Sparkles,
  User,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { ZAICHA_DISCLAIMER } from '../utils/birthstoneData';
import {
  buildUrduHurufWhatsAppUrl,
  generateUrduHurufResult,
  URDU_HURUF_MAP,
  URDU_HURUF_ORDER,
  type UrduHurufResult,
} from '../utils/urduHurufGemstone';
import { useUI } from '../utils/i18n';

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
  return `Urdu-Huruf-Gemstone-${cleaned || 'Report'}.pdf`;
}

function exportUrduHurufPdf(result: UrduHurufResult): void {
  const p = result.profile;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const paintBg = () => {
    doc.setFillColor(15, 8, 36);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setDrawColor(212, 175, 55);
    doc.setLineWidth(0.5);
    doc.rect(6, 6, pageW - 12, pageH - 12);
    doc.setDrawColor(126, 34, 206);
    doc.setLineWidth(0.25);
    doc.rect(8, 8, pageW - 16, pageH - 16);
  };

  paintBg();

  // Header Banner
  doc.setFillColor(29, 15, 66);
  doc.roundedRect(margin, 13, contentW, 28, 3, 3, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, 13, contentW, 28, 3, 3, 'S');

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('NAAM KE URDU HURUF SE GEMSTONE', pageW / 2, 24, { align: 'center' });

  doc.setTextColor(233, 213, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  // Keep Roman/English text crisp in Helvetica (avoid raw Arabic glyphs)
  const safeName = /^[ -~]+$/.test(result.fullName) ? result.fullName : `${p.romanName} Name`;
  doc.text(`Naam: ${safeName}   |   Pehla Urdu Huruf: ${p.romanName}`, pageW / 2, 32, {
    align: 'center',
  });
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(10);
  doc.text(`Gemstone: ${p.gemstone}`, pageW / 2, 37.5, { align: 'center' });

  let y = 48;

  const drawHeader = (title: string) => {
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

  // Summary Card with Huruf Circle + Glossy Stone Circle
  drawHeader('1) PEHLA URDU HURUF AUR GEMSTONE');
  const cardH = 42;
  doc.setFillColor(24, 13, 54);
  doc.roundedRect(margin, y, contentW, cardH, 2.5, 2.5, 'F');
  doc.setDrawColor(147, 51, 234);
  doc.roundedRect(margin, y, contentW, cardH, 2.5, 2.5, 'S');

  // Huruf emblem circle
  const hx = margin + 20;
  const hy = y + cardH / 2;
  doc.setFillColor(56, 23, 112);
  doc.circle(hx, hy, 13, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.7);
  doc.circle(hx, hy, 13, 'S');
  doc.setTextColor(253, 224, 71);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(p.romanName.toUpperCase(), hx, hy + 1.5, { align: 'center' });

  // Glossy colored stone circle
  const sx = margin + 52;
  const sy = y + cardH / 2;
  const [sr, sg, sb] = hexToRgb(p.shadowColor);
  const [pr, pg, pb] = hexToRgb(p.primaryColor);
  const [hr, hg, hb] = hexToRgb(p.highlightColor);
  doc.setFillColor(sr, sg, sb);
  doc.circle(sx, sy, 12.5, 'F');
  doc.setFillColor(pr, pg, pb);
  doc.circle(sx - 1, sy - 1, 10.2, 'F');
  doc.setFillColor(hr, hg, hb);
  doc.circle(sx - 4, sy - 4.2, 3.2, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.6);
  doc.circle(sx, sy, 13, 'S');

  // Right details
  const tx = margin + 72;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Naam: ${safeName}`, tx, y + 10);

  doc.setTextColor(216, 180, 254);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Pehla Urdu Huruf: ${p.romanName}`, tx, y + 17);

  doc.setTextColor(250, 204, 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Gemstone: ${p.gemstone}`, tx, y + 24);

  doc.setTextColor(241, 245, 249);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Lucky Number: ${p.luckyNumber}`, tx, y + 31);
  doc.text(`Lucky Color: ${p.luckyColor}`, tx, y + 36.5);

  y += cardH + 7;

  // Stone Benefit & Wearing Guide
  drawHeader('2) IS STONE KA FAIDA AUR PEHNNE KA TAREEQA');
  const benefitLines = doc.splitTextToSize(p.benefit, contentW - 8);
  const bH = benefitLines.length * 4.9 + 20;
  doc.setFillColor(24, 13, 54);
  doc.roundedRect(margin, y, contentW, bH, 2.5, 2.5, 'F');
  doc.setDrawColor(147, 51, 234);
  doc.roundedRect(margin, y, contentW, bH, 2.5, 2.5, 'S');

  doc.setTextColor(241, 245, 249);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(benefitLines, margin + 4, y + 7.5);

  const metaY = y + benefitLines.length * 4.9 + 11.5;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(9.2);
  doc.text(`Kis Din Pehnein: ${p.wearDay}`, margin + 4, metaY);
  doc.text(`Kis Ungli Me Pehnein: ${p.wearFinger}`, margin + 4, metaY + 5.6);

  y += bH + 7;

  // Personality
  drawHeader('3) PERSONALITY - IS HURUF WALE LOG');
  const ptLinesArr = p.personalityPoints.map((pt, i) =>
    doc.splitTextToSize(`${i + 1}. ${pt}`, contentW - 8),
  );
  const totalPtLines = ptLinesArr.reduce((sum, l) => sum + l.length, 0);
  const pH = totalPtLines * 4.9 + 10;
  doc.setFillColor(24, 13, 54);
  doc.roundedRect(margin, y, contentW, pH, 2.5, 2.5, 'F');
  doc.setDrawColor(147, 51, 234);
  doc.roundedRect(margin, y, contentW, pH, 2.5, 2.5, 'S');

  let py = y + 7.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(241, 245, 249);
  ptLinesArr.forEach((lines) => {
    doc.text(lines, margin + 4, py);
    py += lines.length * 4.9;
  });

  y += pH + 7;

  // Future Mashwara
  drawHeader('4) FUTURE KE LIYE MASHWARA');
  const advLines = doc.splitTextToSize(p.futureMashwara, contentW - 8);
  const advH = advLines.length * 5.2 + 8;
  doc.setFillColor(68, 46, 10);
  doc.roundedRect(margin, y, contentW, advH, 2.5, 2.5, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.roundedRect(margin, y, contentW, advH, 2.5, 2.5, 'S');
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(9.8);
  doc.setTextColor(254, 240, 138);
  doc.text(advLines, margin + 4, y + 6.5);

  // Disclaimer Footer
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(196, 181, 253);
  doc.text(result.disclaimer, pageW / 2, pageH - 11, { align: 'center' });

  doc.save(sanitizePdfFilename(safeName));
}

export const UrduHurufGemstoneTab: React.FC = () => {
  const { language } = useUI();
  const [nameInput, setNameInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<UrduHurufResult | null>(null);

  const whatsappUrl = useMemo(() => (result ? buildUrduHurufWhatsAppUrl(result) : '#'), [result]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) {
      setErrorMsg(
        language === 'ur'
          ? 'براہ کرم اپنا پورا نام اردو یا رومن میں لکھیں۔'
          : 'Baraye meherbani apna Full Name Urdu ya Roman me likhein.',
      );
      return;
    }
    try {
      const next = generateUrduHurufResult(cleaned);
      setErrorMsg('');
      setResult(next);
    } catch {
      setErrorMsg(
        language === 'ur'
          ? 'براہ کرم درست نام لکھیں۔'
          : 'Baraye meherbani sahi naam likhein.',
      );
    }
  };

  const handleManualHurufChange = (huruf: string) => {
    if (!result) return;
    setResult(generateUrduHurufResult(result.fullName, huruf));
  };

  const handleReset = () => {
    setResult(null);
    setErrorMsg('');
  };

  const handleQuickExample = (exampleName: string) => {
    setNameInput(exampleName);
    setErrorMsg('');
    setResult(generateUrduHurufResult(exampleName));
  };

  if (!result) {
    return (
      <form onSubmit={handleSubmit} className="max-w-xl mx-auto space-y-5">
        <div className="rounded-2xl border border-purple-500/35 bg-[#12092B]/80 p-5 sm:p-6 space-y-4 shadow-inner">
          <div className="text-center space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#F6D97A]">
              Naam Ke Urdu Huruf Se Gemstone
            </h2>
            <p className="text-xs sm:text-sm text-purple-200/85">
              Apna naam Urdu ya Roman Urdu me likhein — sirf pehle <b>Urdu Huruf</b> se stone
              niklega (English letter se nahi).
            </p>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#F6D97A]">
              <User className="h-4 w-4" />
              <span>Full Name (Urdu / Roman) *</span>
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Maslan: Aqsa, Shazia, Khadija, Chandni, Ghazala"
              className="w-full rounded-xl border border-purple-400/40 bg-[#1B1040] px-4 py-3 text-sm text-white placeholder-purple-300/50 focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/30"
            />
          </div>

          {/* Quick tap examples */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] text-purple-300 mr-1">Examples:</span>
            {['Aqsa', 'Shazia', 'Khadija', 'Chandni', 'Ghazala'].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => handleQuickExample(ex)}
                className="rounded-lg border border-purple-400/35 bg-[#1B1040] px-2.5 py-1 text-[11px] font-medium text-purple-100 hover:border-[#D4AF37]/70 hover:text-[#FDE68A] transition cursor-pointer"
              >
                {ex}
              </button>
            ))}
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
            <Gem className="h-5 w-5" />
            <span>Mera Gemstone Dekho</span>
          </button>
        </div>

        <p className="text-center text-xs text-purple-200/75 italic">{ZAICHA_DISCLAIMER}</p>
      </form>
    );
  }

  const p = result.profile;

  return (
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
          onClick={() => exportUrduHurufPdf(result)}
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
          <span>Dobara Check Karo</span>
        </button>
      </div>

      {/* Main Card: Big Urdu Huruf Circle + Glossy Stone Color Circle + Items 1-4 & 7 */}
      <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#140A30]/90 p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Two Hero Circles: Big Urdu Huruf Circle + Gemstone Color Circle */}
          <div className="flex items-center justify-center gap-4 sm:gap-5 shrink-0">
            {/* Big Urdu Huruf Circle */}
            <div className="flex flex-col items-center">
              <div className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-full border-2 border-[#D4AF37] bg-gradient-to-br from-[#3A1C71] via-[#261152] to-[#12082E] shadow-2xl shadow-amber-500/20 flex items-center justify-center">
                <div className="absolute inset-1.5 rounded-full border border-[#D4AF37]/35" />
                <span
                  className="text-5xl sm:text-6xl font-bold text-[#FDE68A] leading-none drop-shadow-lg select-none"
                  dir="rtl"
                >
                  {p.huruf}
                </span>
              </div>
              <span className="mt-2 text-xs sm:text-sm font-bold text-[#F6D97A]">
                {p.romanName} ({p.huruf})
              </span>
              <span className="text-[11px] text-purple-300">Pehla Urdu Huruf</span>
            </div>

            {/* Glossy Gemstone Color Circle */}
            <div className="flex flex-col items-center">
              <div
                className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-full border-2 border-[#D4AF37]/80 p-1 shadow-2xl"
                style={{
                  boxShadow: `0 0 36px ${p.primaryColor}55, 0 8px 24px rgba(0,0,0,0.6)`,
                }}
              >
                <div
                  className="h-full w-full rounded-full relative overflow-hidden"
                  style={{
                    background: `radial-gradient(circle at 32% 28%, ${p.highlightColor} 0%, ${p.primaryColor} 42%, ${p.shadowColor} 88%)`,
                  }}
                >
                  <div className="absolute top-3 left-5 h-7 w-11 -rotate-12 rounded-full bg-white/50 blur-[3px]" />
                  <div className="absolute bottom-3 right-5 h-4 w-8 rotate-12 rounded-full bg-white/20 blur-[4px]" />
                </div>
              </div>
              <span className="mt-2 text-xs sm:text-sm font-bold text-[#FDE68A] text-center">
                {p.gemstone}
              </span>
              <span className="text-[11px] text-purple-200" dir="rtl">
                {p.urduStoneName}
              </span>
            </div>
          </div>

          {/* 1, 2, 3, 7 Summary Details */}
          <div className="flex-1 w-full text-center md:text-left space-y-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-purple-300">1. Naam</div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">{result.fullName}</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-purple-400/35 bg-[#1B1040] px-3.5 py-2.5">
                <div className="text-[10px] uppercase tracking-wider text-purple-300">
                  2. Pehla Urdu Huruf
                </div>
                <div className="mt-0.5 text-base font-extrabold text-[#FDE68A]">
                  {p.romanName} ({p.huruf})
                </div>
              </div>
              <div className="rounded-xl border border-purple-400/35 bg-[#1B1040] px-3.5 py-2.5">
                <div className="text-[10px] uppercase tracking-wider text-purple-300">
                  3. Is Huruf Ka Gemstone
                </div>
                <div className="mt-0.5 text-base font-extrabold text-[#FDE68A]">
                  {p.gemstone}
                </div>
              </div>
            </div>

            {/* 7. Lucky Number + Lucky Color */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#1B1040] px-3 py-2 text-center">
                <div className="text-[10px] uppercase tracking-wider text-purple-300">
                  Lucky Number
                </div>
                <div className="mt-0.5 text-base font-extrabold text-[#FDE68A]">
                  {p.luckyNumber}
                </div>
              </div>
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#1B1040] px-3 py-2 text-center">
                <div className="text-[10px] uppercase tracking-wider text-purple-300">
                  Lucky Color
                </div>
                <div className="mt-0.5 text-xs sm:text-sm font-bold text-[#FDE68A]">
                  {p.luckyColor}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Optional Urdu Huruf selector in case a rare name has a different spelling in Urdu */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-500/25 pt-3 text-xs text-purple-200/90">
          <span>
            Urdu Huruf conversion: <strong className="text-[#FDE68A]">{result.convertedHint}</strong>
          </span>
          <label className="inline-flex items-center gap-2">
            <span className="text-purple-300">Huruf badlein:</span>
            <select
              value={p.huruf}
              onChange={(e) => handleManualHurufChange(e.target.value)}
              className="rounded-lg border border-purple-400/40 bg-[#1B1040] px-2.5 py-1 text-xs font-semibold text-[#FDE68A] focus:border-[#D4AF37] focus:outline-none"
            >
              {URDU_HURUF_ORDER.map((ch) => (
                <option key={ch} value={ch}>
                  {URDU_HURUF_MAP[ch].romanName} ({ch}) — {URDU_HURUF_MAP[ch].gemstone}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* 5 & 6: Stone Benefit + Wear Day / Finger */}
      <div className="rounded-2xl border border-purple-500/40 bg-[#140A30]/90 p-5 sm:p-6 shadow-xl space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D06F]">
          <Gem className="h-4 w-4" />
          <span>
            5. Is Stone Ka Faida — {p.gemstone} ({p.urduStoneName})
          </span>
        </div>
        <p className="text-sm leading-relaxed text-slate-100">{p.benefit}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl border border-purple-400/30 bg-[#1C1142] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#F4D06F]">
              6. Kis Din Pehnna Chahiye
            </div>
            <div className="mt-1 text-sm text-white font-medium">{p.wearDay}</div>
          </div>
          <div className="rounded-xl border border-purple-400/30 bg-[#1C1142] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#F4D06F]">
              Kis Ungli Me Pehnna Chahiye
            </div>
            <div className="mt-1 text-sm text-white font-medium">{p.wearFinger}</div>
          </div>
        </div>
      </div>

      {/* 8. Personality */}
      <div className="rounded-2xl border border-purple-500/40 bg-[#140A30]/90 p-5 sm:p-6 shadow-xl space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D06F]">
          <Sparkles className="h-4 w-4" />
          <span>
            8. Personality — {p.romanName} ({p.huruf}) Huruf Wale Log
          </span>
        </div>
        <ul className="space-y-2.5">
          {p.personalityPoints.map((pt, idx) => (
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
      </div>

      {/* 9. Future Ke Liye Mashwara */}
      <div className="rounded-2xl border border-[#D4AF37]/50 bg-gradient-to-r from-amber-900/35 via-amber-800/25 to-purple-900/35 p-5 flex items-start gap-3 shadow-xl">
        <Lightbulb className="h-5 w-5 shrink-0 text-[#FDE68A] mt-0.5" />
        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-wider text-[#F4D06F]">
            9. Future Ke Liye Mashwara
          </div>
          <p className="text-sm font-semibold text-[#FEF08A] leading-relaxed">
            {p.futureMashwara}
          </p>
        </div>
      </div>

      {/* Disclaimer Footer */}
      <p className="text-center text-xs text-purple-200/80 italic pt-1">{result.disclaimer}</p>
    </div>
  );
};
