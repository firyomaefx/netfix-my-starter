export interface OcrCandidate {
  brand: string | null;
  model: string | null;
  confidence: 'low' | 'medium';
  source: 'local_ocr_unverified';
}

const BRAND_PATTERNS: Array<[string, RegExp]> = [
  ['D-Link', /d[- ]?link/i], ['TP-Link', /tp[- ]?link/i], ['ASUS', /asus/i], ['Zyxel', /zyxel/i],
  ['Huawei', /huawei/i], ['ZTE', /zte/i], ['FiberHome', /fiberhome/i], ['Nokia', /nokia/i],
  ['Apple', /iphone|apple/i], ['Samsung', /samsung|galaxy/i], ['Xiaomi/Redmi', /xiaomi|redmi/i],
  ['OPPO', /oppo/i], ['vivo', /vivo/i],
];

/**
 * Conservative local text interpretation. It is not OCR itself and never implies detection.
 * A future lazy Tesseract.js adapter may feed text into this helper, but only after review.
 */
export function interpretLocalOcrText(text: string): OcrCandidate[] {
  const clean = text.trim().replace(/\s+/g, ' ').slice(0, 500);
  if (!clean) return [];
  const candidates: OcrCandidate[] = [];
  for (const [brand, pattern] of BRAND_PATTERNS) {
    if (!pattern.test(clean)) continue;
    const model = clean.match(/[A-Z]{1,4}[- ][A-Z0-9]{2,12}[A-Z0-9-]*/i)?.[0]?.trim() ?? null;
    candidates.push({ brand, model, confidence: model ? 'medium' : 'low', source: 'local_ocr_unverified' });
  }
  return candidates.slice(0, 5);
}
