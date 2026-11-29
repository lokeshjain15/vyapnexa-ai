import { describe, expect, it, vi } from 'vitest';
import { handlePromoGeneration } from '../api/generate-promo';
import { requestPromotionCopy } from '../src/services/promoApi';
import type { GeneratePromoRequest } from '../src/shared/promoSchema';

const validPayload: GeneratePromoRequest = {
  storeName: 'GreenBasket Mart',
  locality: 'Indiranagar',
  language: 'Hindi',
  tone: 'Friendly',
  offerValidUntil: '2026-12-01',
  contactInfo: 'Visit 7 AM - 10 PM',
  currencySymbol: '₹',
  allowOtcPromo: false,
  products: [
    {
      id: 'p1',
      name: 'Fresh Milk 500ml',
      category: 'Dairy & Bakery',
      unit: 'packs',
      quantity: 10,
      originalPrice: 45,
      discountPercent: 20,
      discountedPrice: 36,
      expiryDate: '2026-12-01',
      reasonTag: 'NEAR_EXPIRY',
      isPrescription: false,
    },
  ],
};

describe('Promo API Security, Validation & Fallback', () => {
  it('rejects invalid, zero-stock, pharmacy, and expired-validity API requests with HTTP 400', async () => {
    const emptyRes = await handlePromoGeneration({ storeName: '' }, 'fake-key');
    expect(emptyRes.status).toBe(400);

    const zeroStockRes = await handlePromoGeneration(
      {
        ...validPayload,
        products: [{ ...validPayload.products[0]!, quantity: 0 }],
      },
      'fake-key',
    );
    expect(zeroStockRes.status).toBe(400);

    const pharmacyRes = await handlePromoGeneration(
      {
        ...validPayload,
        products: [
          { ...validPayload.products[0]!, name: 'Paracetamol 500mg', category: 'Pharmacy & OTC' },
        ],
      },
      'fake-key',
    );
    expect(pharmacyRes.status).toBe(400);

    const expiredValidityRes = await handlePromoGeneration(
      {
        ...validPayload,
        offerValidUntil: '2026-12-05', // exceeds product expiryDate 2026-12-01
      },
      'fake-key',
    );
    expect(expiredValidityRes.status).toBe(400);
  });

  it('returns 503 cleanly when GEMINI_API_KEY is missing', async () => {
    const res = await handlePromoGeneration(validPayload, undefined);
    expect(res.status).toBe(503);
  });

  it('rejects malformed Gemini JSON and prohibited medical/invented claims with 502', async () => {
    const malformedMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"headline":"Only one field"}' }] } }],
      }),
    });
    vi.stubGlobal('fetch', malformedMock);
    expect((await handlePromoGeneration(validPayload, 'fake-key')).status).toBe(502);

    const claimMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    headline: 'Guaranteed cure offer',
                    whatsappMessage: 'This milk will cure your fatigue with 50% off!',
                    whatsappStatus: '20% off today',
                    posterTitle: 'Offer',
                    posterBody: 'Fresh Milk 500ml at 36',
                    callToAction: 'Visit today!',
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', claimMock);
    expect((await handlePromoGeneration(validPayload, 'fake-key')).status).toBe(502);
    vi.unstubAllGlobals();
  });

  it('accepts valid Gemini JSON responses matching schema', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    headline: 'Indiranagar ताज़ा बचत ऑफर',
                    whatsappMessage:
                      'नमस्ते Indiranagar! GreenBasket Mart में Fresh Milk 500ml पर 20% छूट — अब ₹36 में।',
                    whatsappStatus: 'GreenBasket Mart: Fresh Milk 500ml अब ₹36 (20% छूट)!',
                    posterTitle: 'GreenBasket Mart ऑफर',
                    posterBody: 'Fresh Milk 500ml — ₹36 (पहले ₹45)',
                    callToAction: 'आज ही दुकान पर आएं (2026-12-01 तक)।',
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await handlePromoGeneration(validPayload, 'fake-key');
    expect(res.status).toBe(200);
    if ('source' in res.body) {
      expect(res.body.source).toBe('gemini');
      expect(res.body.content.whatsappStatus).toContain('₹36');
    }
    vi.unstubAllGlobals();
  });

  it('falls back to clearly labeled verified template copy across Hinglish and Gujarati', async () => {
    const failingFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Gemini unavailable' }),
    });

    const resGu = await requestPromotionCopy(
      { ...validPayload, language: 'Gujarati' },
      failingFetch,
    );
    expect(resGu.source).toBe('template-fallback');
    expect(resGu.notice).toMatch(/Template fallback active/i);
    expect(resGu.content.whatsappStatus).toContain('₹36');

    const resHinglish = await requestPromotionCopy(
      { ...validPayload, language: 'Hinglish' },
      failingFetch,
    );
    expect(resHinglish.source).toBe('template-fallback');
    expect(resHinglish.content.whatsappMessage).toContain('GreenBasket Mart');
  });
});
