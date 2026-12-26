import { describe, expect, it } from 'vitest';
import { DEVICE_IMAGE_LIMITS, detectSupportedImageSignature, interpretLocalOcrText } from '@netfix/measurement';

describe('privacy-safe device identification helpers', () => {
  it('recognizes only supported image signatures', () => {
    expect(detectSupportedImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectSupportedImageSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(detectSupportedImageSignature(new TextEncoder().encode('RIFFxxxxWEBPdata'))).toBe('image/webp');
    expect(detectSupportedImageSignature(new Uint8Array([60, 115, 118, 103]))).toBeNull();
  });

  it('keeps initial image limits safe and metered', () => {
    expect(DEVICE_IMAGE_LIMITS.maxInputBytes).toBe(10_000_000);
    expect(DEVICE_IMAGE_LIMITS.maxCompressedBytes).toBe(1_000_000);
    expect(DEVICE_IMAGE_LIMITS.maxAttempts).toBe(2);
  });

  it('returns candidate labels only as unverified OCR candidates', () => {
    expect(interpretLocalOcrText('TP-Link Archer AX73')).toEqual([
      expect.objectContaining({ brand: 'TP-Link', confidence: 'medium', source: 'local_ocr_unverified' }),
    ]);
    expect(interpretLocalOcrText('')).toEqual([]);
    expect(interpretLocalOcrText('unrecognized text')).toEqual([]);
  });
});
