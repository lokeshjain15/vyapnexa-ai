import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildWhatsAppShareUrl, generatePosterPngDataUrl } from '../src/services/posterGenerator';

describe('posterGenerator', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('encodes WhatsApp share message safely into wa.me URL', () => {
    const url = buildWhatsAppShareUrl('Fresh Paneer 20% OFF!\nVisit Sharma Store & Save');
    expect(url).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(url).toContain('Fresh%20Paneer%2020%25%20OFF!');
  });

  it('returns null gracefully when canvas 2d context is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const result = generatePosterPngDataUrl({
      storeName: 'Sharma Kirana',
      locality: 'Indiranagar',
      posterTitle: 'Weekend Saver',
      posterBody: 'Amul Milk 500ml at Rs 24',
      callToAction: 'Visit today!',
      offerValidUntil: '2026-12-02',
      contactInfo: '9999999999',
    });
    expect(result).toBeNull();
  });

  it('renders poster onto canvas context and exports PNG data URL', () => {
    const ctxMock = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      font: '',
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      measureText: vi.fn(() => ({ width: 100 })),
    } as unknown as CanvasRenderingContext2D;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctxMock);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,MOCK');

    const result = generatePosterPngDataUrl({
      storeName: 'Sharma Kirana',
      locality: 'Indiranagar',
      posterTitle: 'Weekend Saver Offer',
      posterBody: 'Amul Milk 500ml at Rs 24\nFresh Bread at Rs 30',
      callToAction: 'Hurry, limited stock!',
      offerValidUntil: '2026-12-02',
      contactInfo: '9999999999',
    });

    expect(result).toBe('data:image/png;base64,MOCK');
    expect(ctxMock.fillText).toHaveBeenCalled();
  });
});
