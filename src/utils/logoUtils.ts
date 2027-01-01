/**
 * Resizes and compresses a user-selected company logo image from the gallery
 * while preserving exact aspect ratio (square, round, or rectangular) and transparency.
 * Keeps output compact (~10-80 KB) so Firestore workspace documents stay well under size limits.
 */
export const MAX_LOGO_RAW_BYTES = 4 * 1024 * 1024; // 4 MB input allowed from phone gallery
export const MAX_LOGO_DATA_URL_LENGTH = 750000; // safe margin below Firestore 900k rule limit
const MAX_LOGO_DIMENSION = 320;

export function processLogoImageFile(file: File): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve({ ok: false, error: 'Sirf image file chunein (PNG, JPG, WebP, ya SVG).' });
      return;
    }
    if (file.size > MAX_LOGO_RAW_BYTES) {
      resolve({ ok: false, error: 'Logo file 4 MB se chhoti honi chahiye.' });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, error: 'Logo image parhi nahi ja saki.' });
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        resolve({ ok: false, error: 'Logo image khali hai.' });
        return;
      }

      // SVG can stay crisp directly if compact
      if (file.type === 'image/svg+xml') {
        if (rawDataUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
          resolve({ ok: true, dataUrl: rawDataUrl });
        } else {
          resolve({ ok: false, error: 'SVG logo bohat bara hai, PNG ya JPG chunein.' });
        }
        return;
      }

      const img = new Image();
      img.onerror = () => {
        // Fallback to raw data URL if small enough
        if (rawDataUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
          resolve({ ok: true, dataUrl: rawDataUrl });
        } else {
          resolve({ ok: false, error: 'Image format support nahi hai, PNG ya JPG chunein.' });
        }
      };
      img.onload = () => {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) {
          resolve({ ok: false, error: 'Logo image ka size sahi nahi hai.' });
          return;
        }
        const scale = Math.min(1, MAX_LOGO_DIMENSION / Math.max(srcW, srcH));
        const targetW = Math.max(1, Math.round(srcW * scale));
        const targetH = Math.max(1, Math.round(srcH * scale));

        try {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ok: true, dataUrl: rawDataUrl });
            return;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, targetW, targetH);

          // Export PNG first to preserve transparent backgrounds for round/cutout logos
          let out = canvas.toDataURL('image/png');
          if (out.length > 220000) {
            // Switch to compact WebP (still keeps transparency) if photo-like logo is heavy
            const webp = canvas.toDataURL('image/webp', 0.85);
            if (webp.startsWith('data:image/webp') && webp.length < out.length) {
              out = webp;
            }
          }
          if (out.length > MAX_LOGO_DATA_URL_LENGTH) {
            const jpg = canvas.toDataURL('image/jpeg', 0.82);
            if (jpg.length < out.length) out = jpg;
          }
          if (out.length > MAX_LOGO_DATA_URL_LENGTH) {
            resolve({ ok: false, error: 'Logo image bohat bhari hai, chhoti image chunein.' });
            return;
          }
          resolve({ ok: true, dataUrl: out });
        } catch {
          if (rawDataUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
            resolve({ ok: true, dataUrl: rawDataUrl });
          } else {
            resolve({ ok: false, error: 'Logo optimize nahi ho saka.' });
          }
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
